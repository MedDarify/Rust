//! Runs the agents over one store: reads the facts, asks the rules in `core::agents`,
//! and puts the answers on the pile. Also keeps the alerts up to date.
use super::decisions::{self, Edits};
use super::log::{self, Actor};
use super::orders::number;
use crate::core::agents::{self as rules, Item, OddOrder, Proposal, Refund, Rules};
use crate::core::forecast;
use crate::core::money::{group, usd_round};
use crate::db;
use crate::entities::{agents, alerts, channels, decisions as slips, products, stores};
use crate::error::Result;
use chrono::Utc;
use sea_orm::*;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

#[derive(Default, Serialize)]
pub struct Report {
    pub checked: usize,
    pub raised: usize,
    pub auto_approved: usize,
}

#[derive(FromQueryResult)]
struct Sold {
    product_id: Uuid,
    ago: i32,
    qty: i64,
}

/// Units sold per product for the last `days` days, oldest first.
pub async fn daily_sales(db: &impl ConnectionTrait, store: Uuid, days: i32) -> Result<HashMap<Uuid, Vec<i32>>, DbErr> {
    let sold: Vec<Sold> = db::rows(
        db,
        "SELECT i.product_id, floor(extract(epoch FROM now() - o.placed_at) / 86400)::int AS ago, sum(i.qty)::bigint AS qty
         FROM order_items i JOIN orders o ON o.id = i.order_id
         WHERE o.store_id = $1 AND o.status <> 'cancelled' AND o.placed_at > now() - $2 * interval '1 day'
         GROUP BY 1, 2",
        vec![store.into(), days.into()],
    )
    .await?;
    let mut out: HashMap<Uuid, Vec<i32>> = HashMap::new();
    for s in sold {
        if (0..days).contains(&s.ago) {
            out.entry(s.product_id).or_insert_with(|| vec![0; days as usize])[(days - 1 - s.ago) as usize] = s.qty as i32;
        }
    }
    Ok(out)
}

pub fn item(p: &products::Model, daily: Option<&Vec<i32>>) -> Item {
    Item {
        id: p.id,
        name: p.name.clone(),
        category: p.category.clone(),
        supplier: p.supplier.clone(),
        price: p.price_cents,
        cost: p.cost_cents,
        on_hand: p.on_hand,
        inbound: p.inbound,
        lead_days: p.lead_days,
        rival: p.rival_name.clone().zip(p.rival_price_cents),
        daily: daily.cloned().unwrap_or_else(|| vec![0; 14]),
    }
}

#[derive(FromQueryResult)]
struct RefundRow {
    request: Uuid,
    order_id: Uuid,
    number: i32,
    customer: String,
    reason: String,
    note: String,
    amount: i64,
    order_left: i64,
    shipped: bool,
    past_orders: i64,
    past_refunds: i64,
    spent: i64,
}

#[derive(FromQueryResult)]
struct OddRow {
    id: Uuid,
    number: i32,
    customer: String,
    total: i64,
    risk: i32,
    risk_notes: serde_json::Value,
}

/// Runs every agent, or just one, and returns what happened.
pub async fn run(db: &DatabaseConnection, store_id: Uuid, only: Option<&str>) -> Result<Report> {
    let Some(store) = stores::Entity::find_by_id(store_id).one(db).await? else { return Ok(Report::default()) };
    let agents = agents::Entity::find().filter(agents::Column::StoreId.eq(store_id)).all(db).await?;
    let catalog = products::Entity::find().filter(products::Column::StoreId.eq(store_id)).order_by_asc(products::Column::Name).all(db).await?;
    let sold = daily_sales(db, store_id, 14).await?;
    let items: Vec<Item> = catalog.iter().map(|p| item(p, sold.get(&p.id))).collect();
    let mut report = Report::default();

    for agent in agents {
        if agent.paused || only.is_some_and(|o| o != agent.kind) {
            continue;
        }
        let limits = Rules { auto_approve: agent.auto_approve, amount_limit: agent.amount_limit_cents, percent_limit: agent.percent_limit, min_confidence: agent.min_confidence };
        let (checked, proposals): (usize, Vec<Proposal>) = match agent.kind.as_str() {
            "stock" => (items.len(), items.iter().filter_map(|i| rules::stock(i, &limits)).collect()),
            "pricing" => {
                let fee = db::number(db, "SELECT avg(fee_bps)::bigint AS n FROM channels WHERE store_id = $1", vec![store_id.into()]).await? as i32;
                (items.len(), items.iter().filter_map(|i| rules::pricing(i, &limits, fee)).collect())
            }
            "care" => {
                let open: Vec<RefundRow> = db::rows(
                    db,
                    "SELECT r.id AS request, o.id AS order_id, o.number, c.name AS customer, r.reason, r.note, r.amount_cents AS amount,
                            o.total_cents - o.refunded_cents AS order_left, o.shipped_at IS NOT NULL AS shipped,
                            (SELECT count(*) FROM orders x WHERE x.customer_id = c.id) AS past_orders,
                            (SELECT count(*) FROM orders x WHERE x.customer_id = c.id AND x.refunded_cents > 0 AND x.placed_at > now() - interval '90 days') AS past_refunds,
                            (SELECT coalesce(sum(x.total_cents - x.refunded_cents), 0)::bigint FROM orders x WHERE x.customer_id = c.id AND x.status <> 'cancelled') AS spent
                     FROM refund_requests r JOIN orders o ON o.id = r.order_id JOIN customers c ON c.id = o.customer_id
                     WHERE r.store_id = $1 AND r.status = 'open'",
                    vec![store_id.into()],
                )
                .await?;
                let n = open.len();
                (n, open.into_iter().map(|r| {
                    rules::care(&Refund {
                        request: r.request, order: r.order_id, number: number(&store.order_prefix, r.number), customer: r.customer, reason: r.reason, note: r.note,
                        amount: r.amount, order_left: r.order_left, shipped: r.shipped, past_orders: r.past_orders, past_refunds: r.past_refunds, spent: r.spent,
                    }, &limits)
                }).collect())
            }
            "risk" => {
                let odd: Vec<OddRow> = db::rows(
                    db,
                    "SELECT o.id, o.number, c.name AS customer, o.total_cents AS total, o.risk, o.risk_notes
                     FROM orders o JOIN customers c ON c.id = o.customer_id
                     WHERE o.store_id = $1 AND o.status = 'paid' ORDER BY o.placed_at DESC LIMIT 500",
                    vec![store_id.into()],
                )
                .await?;
                let n = odd.len();
                (n, odd.into_iter().filter_map(|o| {
                    rules::risk(&OddOrder { id: o.id, number: number(&store.order_prefix, o.number), customer: o.customer, total: o.total, risk: o.risk, why: serde_json::from_value(o.risk_notes).unwrap_or_default() }, &limits)
                }).collect())
            }
            _ => {
                let missing: Vec<_> = catalog.iter().filter(|p| p.category == "Wear" && !p.has_size_guide).map(|p| (p.id, p.name.clone())).collect();
                let texts = catalog.iter().zip(&items).filter_map(|(p, i)| rules::catalog_text(i, p.description.split_whitespace().count(), &limits));
                (items.len(), texts.chain(rules::catalog_sizes(&missing, &limits)).collect())
            }
        };
        report.checked += checked;

        // Don't ask again about something that is waiting, or that a person answered lately.
        let known: HashSet<(String, Option<Uuid>)> = slips::Entity::find()
            .filter(slips::Column::StoreId.eq(store_id))
            .filter(slips::Column::Agent.eq(&agent.kind))
            .filter(Condition::any().add(slips::Column::Status.eq("waiting")).add(slips::Column::DecidedAt.gt(Utc::now() - chrono::Duration::days(3))))
            .all(db)
            .await?
            .into_iter()
            .map(|d| (d.kind, d.subject_id))
            .collect();
        let actor = Actor::agent(&agent.kind);
        let (mut raised, mut alone) = (0, 0);
        for p in proposals {
            // A new refund request is always a new question.
            if known.contains(&(p.kind.to_string(), p.subject)) {
                continue;
            }
            let by_itself = p.runs_alone(&limits);
            let tx = db.begin().await?;
            let d = decisions::raise(&tx, store_id, &agent.kind, p).await?;
            if by_itself {
                match decisions::approve(&tx, store_id, d.id, &actor, Edits::default()).await {
                    Ok(_) => alone += 1,
                    // Leave the question out; the next run looks at fresh facts.
                    Err(e) => {
                        tracing::warn!(agent = agent.kind, error = e.message, "could not act alone");
                        tx.rollback().await?;
                        continue;
                    }
                }
            } else {
                log::write(&tx, store_id, &actor, "asked", d.title.clone(), Some(format!("/app/approvals?slip={}", d.id)), Some(d.id)).await?;
            }
            tx.commit().await?;
            raised += 1;
        }
        report.raised += raised;
        report.auto_approved += alone;
        let mut a = agent.into_active_model();
        a.last_run_at = Set(Some(Utc::now()));
        a.update(db).await?;
    }
    if only.is_none() {
        refresh_alerts(db, store_id, &items).await?;
    }
    Ok(report)
}

struct Found {
    key: String,
    severity: &'static str,
    title: String,
    body: String,
    link: String,
}

/// Opens alerts for problems that are here now and closes the ones that went away.
async fn refresh_alerts(db: &DatabaseConnection, store: Uuid, items: &[Item]) -> Result<()> {
    let mut found = Vec::new();
    for i in items {
        let pace = forecast::pace(&i.daily);
        let Some(cover) = forecast::cover_days(i.on_hand, pace) else { continue };
        let link = format!("/app/products/{}", i.id);
        if i.on_hand == 0 {
            found.push(Found { key: format!("stock:{}", i.id), severity: "critical", title: format!("{} is sold out", i.name), body: format!("It sells about {} a week.", usd_round((pace * 7.0 * i.price as f64) as i64)), link });
        } else if cover < i.lead_days as f64 {
            let severity = if cover < 5.0 { "critical" } else { "warning" };
            found.push(Found { key: format!("stock:{}", i.id), severity, title: format!("{} runs out in {} days", i.name, cover.floor()), body: format!("{} left, selling {pace:.1} a day. {} needs {} days to deliver.", group(i.on_hand as u64), i.supplier, i.lead_days), link });
        } else if cover > 150.0 {
            found.push(Found { key: format!("slow:{}", i.id), severity: "info", title: format!("{} has {} days of stock", i.name, group(cover as u64)), body: format!("{} of cash is tied up in it.", usd_round(i.on_hand as i64 * i.cost)), link });
        }
    }
    for c in channels::Entity::find().filter(channels::Column::StoreId.eq(store)).filter(channels::Column::Status.eq("error")).all(db).await? {
        found.push(Found { key: format!("channel:{}", c.id), severity: "critical", title: format!("{} stopped syncing", c.name), body: c.error.unwrap_or_else(|| "The last sync failed.".into()), link: format!("/app/channels/{}", c.id) });
    }
    #[derive(FromQueryResult)]
    struct Rate {
        n: i64,
        back: i64,
    }
    if let Some(r) = db::row::<Rate>(db, "SELECT count(*) AS n, count(*) FILTER (WHERE refunded_cents > 0) AS back FROM orders WHERE store_id = $1 AND placed_at > now() - interval '30 days'", vec![store.into()]).await?
        && r.n >= 50 && r.back * 100 > r.n * 5
    {
        found.push(Found { key: "refunds".into(), severity: "warning", title: format!("{:.1}% of orders were refunded this month", r.back as f64 * 100.0 / r.n as f64), body: format!("{} of {} orders. Under 5% is healthy.", r.back, r.n), link: "/app/insights".into() });
    }

    let open = alerts::Entity::find().filter(alerts::Column::StoreId.eq(store)).filter(alerts::Column::ResolvedAt.is_null()).all(db).await?;
    // A person closed it: stay quiet for a week.
    let quiet: HashSet<String> = alerts::Entity::find()
        .filter(alerts::Column::StoreId.eq(store))
        .filter(alerts::Column::ResolvedAt.gt(Utc::now() - chrono::Duration::days(7)))
        .all(db).await?.into_iter().map(|a| a.key).collect();
    let keys: HashSet<&str> = found.iter().map(|f| f.key.as_str()).collect();
    for a in &open {
        if !keys.contains(a.key.as_str()) {
            let mut a = a.clone().into_active_model();
            a.resolved_at = Set(Some(Utc::now()));
            a.update(db).await?;
        }
    }
    for f in found {
        if let Some(a) = open.iter().find(|a| a.key == f.key) {
            let mut a = a.clone().into_active_model();
            a.severity = Set(f.severity.into());
            a.title = Set(f.title);
            a.body = Set(f.body);
            a.update(db).await?;
        } else if !quiet.contains(&f.key) {
            alerts::ActiveModel {
                id: Set(Uuid::new_v4()),
                store_id: Set(store),
                key: Set(f.key),
                severity: Set(f.severity.into()),
                title: Set(f.title),
                body: Set(f.body),
                link: Set(Some(f.link)),
                resolved_at: Set(None),
                created_at: Set(Utc::now()),
            }
            .insert(db)
            .await?;
        }
    }
    Ok(())
}
