use crate::auth::Ctx;
use crate::core::{csv, money::{change, usd}, roles::Role};
use crate::db::{number, row, rows};
use crate::entities::{activities, customers, decisions, orders};
use crate::error::{self, Api, Body, Query, Result};
use crate::services::log::{self, Actor};
use crate::services::orders::{self as service, NewOrder};
use crate::state::App;
use axum::extract::Path;
use axum::http::header;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/orders", get(list).post(create))
        .route("/orders/stats", get(stats))
        .route("/orders/export", get(export))
        .route("/orders/{id}", get(one))
        .route("/orders/{id}/{action}", post(act))
}

#[derive(Deserialize)]
struct Filter {
    #[serde(default)]
    channel: String,
    #[serde(default)]
    status: String,
    #[serde(default)]
    q: String,
    #[serde(default)]
    page: u32,
}

#[derive(FromQueryResult, Serialize)]
struct Row {
    id: Uuid,
    number: i32,
    status: String,
    total_cents: i64,
    refunded_cents: i64,
    risk: i32,
    express: bool,
    placed_at: DateTimeUtc,
    customer_id: Uuid,
    customer: String,
    city: String,
    channel: String,
    channel_name: String,
    art: Option<String>,
    tint: Option<String>,
    item: Option<String>,
    units: i64,
}
use sea_orm::prelude::DateTimeUtc;

const WHERE: &str = "o.store_id = $1 AND ($2 = '' OR ch.kind = $2)
    AND ($3 = '' OR o.status = $3 OR ($3 = 'attention' AND (o.status = 'held' OR (o.status = 'paid' AND o.risk >= 60)
         OR EXISTS (SELECT 1 FROM refund_requests r WHERE r.order_id = o.id AND r.status = 'open'))))
    AND ($4 = '' OR c.name ILIKE '%' || $4 || '%' OR c.email ILIKE '%' || $4 || '%' OR o.number::text LIKE $4 || '%')";
const PAGE: u32 = 20;

fn values(ctx: &Ctx, f: &Filter) -> Vec<Value2> {
    // People paste "#FW-1024" from an email; only the digits matter.
    let q = f.q.trim();
    let digits = q.rsplit('-').next().unwrap_or("").trim_start_matches('#');
    let q = if q.starts_with('#') && !digits.is_empty() { digits } else { q };
    let q = q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_");
    vec![ctx.store.id.into(), f.channel.clone().into(), f.status.clone().into(), q.into()]
}
type Value2 = sea_orm::Value;

fn list_sql(tail: &str) -> String {
    format!(
        "SELECT o.id, o.number, o.status, o.total_cents, o.refunded_cents, o.risk, o.express, o.placed_at, c.id AS customer_id, c.name AS customer, o.ship_city AS city,
                ch.kind AS channel, ch.name AS channel_name, first.art, first.tint, first.name AS item,
                (SELECT coalesce(sum(qty), 0)::bigint FROM order_items i WHERE i.order_id = o.id) AS units
         FROM orders o JOIN customers c ON c.id = o.customer_id JOIN channels ch ON ch.id = o.channel_id
         LEFT JOIN LATERAL (SELECT p.art, p.tint, p.name FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id ORDER BY i.unit_cents * i.qty DESC LIMIT 1) first ON true
         WHERE {WHERE} ORDER BY o.placed_at DESC {tail}"
    )
}

async fn list(ctx: Ctx, Query(f): Query<Filter>) -> Api<Value> {
    #[derive(FromQueryResult, Serialize)]
    struct Count {
        channel: String,
        name: String,
        n: i64,
    }
    let total = number(
        &ctx.db,
        &format!("SELECT count(*) AS n FROM orders o JOIN customers c ON c.id = o.customer_id JOIN channels ch ON ch.id = o.channel_id WHERE {WHERE}"),
        values(&ctx, &f),
    )
    .await?;
    let offset = Ord::min(f.page, 100_000) * PAGE;
    let orders: Vec<Row> = rows(&ctx.db, &list_sql(&format!("LIMIT {PAGE} OFFSET {offset}")), values(&ctx, &f)).await?;
    let channels: Vec<Count> = rows(
        &ctx.db,
        "SELECT ch.kind AS channel, ch.name, count(o.id) AS n FROM channels ch LEFT JOIN orders o ON o.channel_id = ch.id WHERE ch.store_id = $1 GROUP BY ch.id ORDER BY n DESC",
        vec![ctx.store.id.into()],
    )
    .await?;
    Ok(Json(json!({ "orders": orders, "total": total, "page": f.page, "pages": (total as u32).div_ceil(PAGE), "channels": channels })))
}

async fn stats(ctx: Ctx) -> Api<Value> {
    #[derive(FromQueryResult)]
    struct S {
        n: i64,
        n0: i64,
        revenue: i64,
        revenue0: i64,
        attention: i64,
        to_ship: i64,
        shipped: i64,
        on_time: i64,
    }
    #[derive(FromQueryResult)]
    struct Day {
        n: i64,
        revenue: i64,
    }
    let id = ctx.store.id;
    let s: S = row(
        &ctx.db,
        "SELECT count(*) FILTER (WHERE new) AS n, count(*) FILTER (WHERE NOT new) AS n0,
                coalesce(sum(total_cents - refunded_cents) FILTER (WHERE new), 0)::bigint AS revenue,
                coalesce(sum(total_cents - refunded_cents) FILTER (WHERE NOT new), 0)::bigint AS revenue0,
                (SELECT count(*) FROM orders o WHERE o.store_id = $1 AND (o.status = 'held' OR (o.status = 'paid' AND o.risk >= 60) OR EXISTS (SELECT 1 FROM refund_requests r WHERE r.order_id = o.id AND r.status = 'open'))) AS attention,
                (SELECT count(*) FROM orders o WHERE o.store_id = $1 AND o.status = 'paid') AS to_ship,
                count(*) FILTER (WHERE shipped_at IS NOT NULL) AS shipped,
                count(*) FILTER (WHERE shipped_at - placed_at < interval '24 hours') AS on_time
         FROM (SELECT *, placed_at > now() - interval '7 days' AS new FROM orders WHERE store_id = $1 AND status <> 'cancelled' AND placed_at > now() - interval '14 days') t",
        vec![id.into()],
    )
    .await?
    .ok_or_else(|| error::missing("store"))?;
    let days: Vec<Day> = rows(
        &ctx.db,
        "SELECT count(o.id) AS n, coalesce(sum(o.total_cents - o.refunded_cents), 0)::bigint AS revenue
         FROM generate_series(0, 13) d LEFT JOIN orders o ON o.store_id = $1 AND o.status <> 'cancelled' AND o.placed_at <= now() - d * interval '1 day' AND o.placed_at > now() - (d + 1) * interval '1 day'
         GROUP BY d ORDER BY d DESC",
        vec![id.into()],
    )
    .await?;
    Ok(Json(json!({
        "orders": s.n, "orders_change": change(s.n, s.n0), "revenue_cents": s.revenue, "revenue_change": change(s.revenue, s.revenue0),
        "average_cents": if s.n > 0 { s.revenue / s.n } else { 0 }, "attention": s.attention, "to_ship": s.to_ship,
        "on_time": if s.shipped > 0 { Some(s.on_time * 100 / s.shipped) } else { None },
        "orders_daily": days.iter().map(|d| d.n).collect::<Vec<_>>(), "revenue_daily": days.iter().map(|d| d.revenue).collect::<Vec<_>>(),
    })))
}

pub fn file(name: &str, text: String) -> Response {
    ([(header::CONTENT_TYPE, "text/csv; charset=utf-8".to_string()), (header::CONTENT_DISPOSITION, format!("attachment; filename=\"{name}\""))], text).into_response()
}

async fn export(ctx: Ctx, Query(f): Query<Filter>) -> Result<Response> {
    let orders: Vec<Row> = rows(&ctx.db, &list_sql("LIMIT 10000"), values(&ctx, &f)).await?;
    let mut out = csv::line(&["order", "placed", "status", "customer", "city", "channel", "units", "total", "refunded"].map(String::from));
    for o in orders {
        out += &csv::line(&[
            service::number(&ctx.store.order_prefix, o.number), o.placed_at.to_rfc3339(), o.status, o.customer, o.city, o.channel_name, o.units.to_string(),
            format!("{:.2}", o.total_cents as f64 / 100.0), format!("{:.2}", o.refunded_cents as f64 / 100.0),
        ]);
    }
    Ok(file("orders.csv", out))
}

async fn one(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    #[derive(FromQueryResult, Serialize)]
    struct Line {
        product_id: Uuid,
        name: String,
        sku: String,
        art: String,
        tint: String,
        qty: i32,
        unit_cents: i64,
        cost_cents: i64,
    }
    let order = orders::Entity::find_by_id(id).filter(orders::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("order"))?;
    let customer = customers::Entity::find_by_id(order.customer_id).one(&ctx.db).await?;
    let channel = crate::entities::channels::Entity::find_by_id(order.channel_id).one(&ctx.db).await?;
    let lines: Vec<Line> = rows(
        &ctx.db,
        "SELECT p.id AS product_id, p.name, p.sku, p.art, p.tint, i.qty, i.unit_cents, p.cost_cents FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = $1 ORDER BY i.unit_cents * i.qty DESC",
        vec![id.into()],
    )
    .await?;
    let log = activities::Entity::find()
        .filter(activities::Column::StoreId.eq(ctx.store.id))
        .filter(activities::Column::Link.eq(format!("/app/orders/{id}")))
        .order_by_desc(activities::Column::CreatedAt)
        .limit(20)
        .all(&ctx.db)
        .await?;
    #[derive(FromQueryResult, Serialize)]
    struct Spent {
        orders: i64,
        spent_cents: i64,
    }
    let history: Option<Spent> = row(
        &ctx.db,
        "SELECT count(*) AS orders, coalesce(sum(total_cents - refunded_cents), 0)::bigint AS spent_cents FROM orders WHERE customer_id = $1 AND status <> 'cancelled'",
        vec![order.customer_id.into()],
    )
    .await?;
    let slip = decisions::Entity::find()
        .filter(decisions::Column::StoreId.eq(ctx.store.id))
        .filter(decisions::Column::Status.eq("waiting"))
        .filter(Condition::any().add(decisions::Column::SubjectId.eq(id)).add(sea_orm::sea_query::Expr::cust_with_values("payload->>'order_id' = $1", [id.to_string()])))
        .one(&ctx.db)
        .await?;
    let refund = crate::entities::refund_requests::Entity::find().filter(crate::entities::refund_requests::Column::OrderId.eq(id)).one(&ctx.db).await?;
    Ok(Json(json!({ "order": order, "customer": customer, "channel": channel, "lines": lines, "log": log, "history": history, "slip": slip, "refund": refund })))
}

async fn create(ctx: Ctx, Body(b): Body<NewOrder>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    let tx = ctx.db.begin().await?;
    let o = service::create(&tx, ctx.store.id, b).await?;
    let name = service::number(&ctx.store.order_prefix, o.number);
    log::write(&tx, ctx.store.id, &Actor::from(&ctx), "created", format!("Order {name} for {}", usd(o.total_cents)), Some(format!("/app/orders/{}", o.id)), None).await?;
    tx.commit().await?;
    // Let the risk agent look at it now, not at the next round.
    crate::services::agents::run(&ctx.db, ctx.store.id, Some("risk")).await?;
    Ok(Json(json!({ "id": o.id, "number": name })))
}

#[derive(Deserialize, Default)]
struct Action {
    amount_cents: Option<i64>,
    tracking: Option<String>,
}

async fn act(ctx: Ctx, Path((id, action)): Path<(Uuid, String)>, Body(b): Body<Action>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    let tx = ctx.db.begin().await?;
    let o = service::find(&tx, ctx.store.id, id).await?;
    let name = service::number(&ctx.store.order_prefix, o.number);
    let wrong = |need: &str| Err(error::conflict(format!("Order {name} is {}. Only {need} orders can do this.", o.status)));
    let status = o.status.clone();
    let (verb, note) = match (action.as_str(), status.as_str()) {
        ("ship", "paid") => {
            let tracking = b.tracking.unwrap_or_default().trim().to_string();
            if tracking.is_empty() || tracking.len() > 60 {
                return Err(error::field("tracking", "Enter the tracking number."));
            }
            let mut o = o.into_active_model();
            (o.status, o.tracking, o.shipped_at) = (Set("shipped".into()), Set(Some(tracking.clone())), Set(Some(Utc::now())));
            o.update(&tx).await?;
            ("shipped", format!("Order {name} with tracking {tracking}"))
        }
        ("ship", _) => return wrong("paid"),
        ("hold", "paid") | ("release", "held") => {
            let hold = action == "hold";
            let mut o = o.into_active_model();
            o.status = Set(if hold { "held" } else { "paid" }.into());
            if !hold {
                // A person looked at it and said it is fine.
                (o.risk, o.risk_notes) = (Set(0), Set(json!([])));
            }
            o.update(&tx).await?;
            close_hold_slip(&tx, &ctx, id, hold).await?;
            (if hold { "held" } else { "released" }, format!("Order {name}"))
        }
        ("hold", _) => return wrong("paid"),
        ("release", _) => return wrong("held"),
        ("cancel", "paid" | "held") => {
            let mut o = o.into_active_model();
            o.status = Set("cancelled".into());
            o.update(&tx).await?;
            service::restock(&tx, id).await?;
            close_hold_slip(&tx, &ctx, id, false).await?;
            ("cancelled", format!("Order {name}. Its units are back on the shelf"))
        }
        ("cancel", _) => return wrong("unshipped"),
        ("refund", "cancelled" | "refunded") => return wrong("paid or shipped"),
        ("refund", _) => {
            let cents = b.amount_cents.unwrap_or(o.total_cents - o.refunded_cents);
            service::refund(&tx, o, cents).await?;
            ("refunded", format!("{} on order {name}", usd(cents)))
        }
        _ => return Err(error::missing("action")),
    };
    log::write(&tx, ctx.store.id, &Actor::from(&ctx), verb, note, Some(format!("/app/orders/{id}")), None).await?;
    tx.commit().await?;
    Ok(Json(json!({ "ok": true })))
}

/// The person did by hand what a waiting slip was asking about, so the slip is answered too.
async fn close_hold_slip(db: &impl ConnectionTrait, ctx: &Ctx, order: Uuid, held: bool) -> Result<()> {
    let slip = decisions::Entity::find()
        .filter(decisions::Column::StoreId.eq(ctx.store.id))
        .filter(decisions::Column::Kind.eq("hold"))
        .filter(decisions::Column::SubjectId.eq(order))
        .filter(decisions::Column::Status.eq("waiting"))
        .one(db)
        .await?;
    if let Some(d) = slip {
        let mut d = d.into_active_model();
        d.status = Set(if held { "approved" } else { "rejected" }.into());
        d.undo = Set(held.then(|| json!({ "order_id": order })));
        d.reject_reason = Set((!held).then(|| "Handled on the order page".into()));
        d.decided_by = Set(Some(ctx.name.clone()));
        d.decided_at = Set(Some(Utc::now()));
        d.update(db).await?;
    }
    Ok(())
}
