//! Ask: answers questions about the store from its own numbers. It matches words to a set
//! of reports; there is no language model behind it, so it never makes a number up.
use super::decisions::waiting;
use crate::auth::Ctx;
use crate::core::{forecast, money::{change, group, usd, usd_round}};
use crate::db::{row, rows};
use crate::entities::products;
use crate::error::{self, Api, Body, Query, Result};
use crate::services::agents::daily_sales;
use crate::state::App;
use axum::routing::{get, post};
use axum::{Json, Router};
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new().route("/ask", post(ask)).route("/search", get(search))
}

#[derive(Default, Serialize)]
struct Answer {
    text: String,
    stats: Vec<(String, String)>,
    /// Label and cents, drawn as a split bar.
    parts: Vec<(String, i64)>,
    rows: Vec<Line>,
    /// Which records the numbers came from.
    sources: Vec<&'static str>,
    action: Option<(String, String)>,
    next: Vec<&'static str>,
}

#[derive(Default, Serialize)]
struct Line {
    title: String,
    sub: String,
    value: String,
    link: Option<String>,
    art: Option<(String, String)>,
}

#[derive(Debug, PartialEq, Clone, Copy)]
enum Topic {
    Order(i32),
    Stock,
    Slow,
    Approvals,
    Refunds,
    Channels,
    Best,
    Customers,
    Forecast,
    Revenue,
    Unknown,
}

fn topic(q: &str) -> Topic {
    let q = q.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| q.contains(w));
    if (has(&["order"]) || q.contains('#')) && let Some(n) = q.split(|c: char| !c.is_ascii_digit()).filter(|s| s.len() >= 3).find_map(|s| s.parse().ok()) {
        return Topic::Order(n);
    }
    if has(&["run out", "runs out", "sell out", "sold out", "low stock", "reorder", "restock", "out of stock"]) {
        Topic::Stock
    } else if has(&["slow", "overstock", "too much", "not selling", "tied up", "dead stock"]) {
        Topic::Slow
    } else if has(&["approv", "waiting", "sign", "slip", "need me", "needs me", "decide"]) {
        Topic::Approvals
    } else if has(&["refund", "return", "complain"]) {
        Topic::Refunds
    } else if has(&["channel", "amazon", "tiktok", "wholesale", "fee"]) {
        Topic::Channels
    } else if has(&["best", "top", "popular", "most sold"]) && !has(&["customer"]) {
        Topic::Best
    } else if has(&["customer", "regular", "vip", "who buys", "who spends", "buyer"]) {
        Topic::Customers
    } else if has(&["forecast", "next week", "predict", "goal", "expect"]) {
        Topic::Forecast
    } else if has(&["revenue", "sales", "sell", "sold", "money", "earn", "week", "today", "orders", "doing"]) {
        Topic::Revenue
    } else if has(&["stock", "inventory"]) {
        Topic::Stock
    } else {
        Topic::Unknown
    }
}

#[derive(Deserialize)]
struct Question {
    question: String,
}

async fn ask(ctx: Ctx, Body(b): Body<Question>) -> Api<Answer> {
    let q = b.question.trim();
    if q.is_empty() || q.chars().count() > 500 {
        return Err(error::field("question", "Ask something in up to 500 characters."));
    }
    let a = match topic(q) {
        Topic::Order(n) => order(&ctx, n).await?,
        Topic::Stock => stock(&ctx).await?,
        Topic::Slow => slow(&ctx).await?,
        Topic::Approvals => approvals(&ctx).await?,
        Topic::Refunds => refunds(&ctx).await?,
        Topic::Channels => channels(&ctx).await?,
        Topic::Best => best(&ctx).await?,
        Topic::Customers => customers(&ctx).await?,
        Topic::Forecast => outlook(&ctx).await?,
        Topic::Revenue => revenue(&ctx).await?,
        Topic::Unknown => Answer {
            text: "I can't answer that one. I know your sales, stock, channels, refunds, customers, slips and single orders. Try one of these:".into(),
            next: vec!["How are sales this week?", "What runs out next?", "Compare my channels", "Why do people ask for refunds?"],
            ..Default::default()
        },
    };
    Ok(Json(a))
}

async fn order(ctx: &Ctx, n: i32) -> Result<Answer> {
    #[derive(FromQueryResult)]
    struct O {
        id: Uuid,
        status: String,
        total_cents: i64,
        customer: String,
        channel: String,
        tracking: Option<String>,
    }
    let o: Option<O> = row(&ctx.db, "SELECT o.id, o.status, o.total_cents, c.name AS customer, ch.name AS channel, o.tracking FROM orders o JOIN customers c ON c.id = o.customer_id JOIN channels ch ON ch.id = o.channel_id WHERE o.store_id = $1 AND o.number = $2", vec![ctx.store.id.into(), n.into()]).await?;
    let name = crate::services::orders::number(&ctx.store.order_prefix, n);
    Ok(match o {
        None => Answer { text: format!("There is no order {name} in this store."), next: vec!["How are sales this week?"], ..Default::default() },
        Some(o) => Answer {
            text: format!("Order {name} is {}. {} bought it through {}{}", o.status, o.customer, o.channel, o.tracking.map_or(".".into(), |t| format!(", and its tracking number is {t}."))),
            stats: vec![("Total".into(), usd(o.total_cents)), ("Status".into(), o.status)],
            sources: vec!["Orders"],
            action: Some(("Open the order".into(), format!("/app/orders/{}", o.id))),
            next: vec!["What needs my signature?"],
            ..Default::default()
        },
    })
}

async fn shelves(ctx: &Ctx) -> Result<Vec<(products::Model, f64, Option<f64>)>> {
    let mut sold = daily_sales(&ctx.db, ctx.store.id, 14).await?;
    let all = products::Entity::find().filter(products::Column::StoreId.eq(ctx.store.id)).all(&ctx.db).await?;
    Ok(all.into_iter().map(|p| {
        let pace = forecast::pace(&sold.remove(&p.id).unwrap_or_else(|| vec![0; 14]));
        let cover = forecast::cover_days(p.on_hand, pace);
        (p, pace, cover)
    }).collect())
}

fn product_line(p: &products::Model, sub: String, value: String) -> Line {
    Line { title: p.name.clone(), sub, value, link: Some(format!("/app/products/{}", p.id)), art: Some((p.art.clone(), p.tint.clone())) }
}

async fn stock(ctx: &Ctx) -> Result<Answer> {
    let mut low: Vec<_> = shelves(ctx).await?.into_iter().filter_map(|(p, pace, c)| c.filter(|c| *c < p.lead_days as f64 + 4.0).map(|c| (p, pace, c))).collect();
    low.sort_by(|a, b| a.2.total_cmp(&b.2));
    let first = match low.first() {
        None => "Nothing is close to running out. Every product lasts longer than its supplier needs to deliver.".to_string(),
        Some((p, _, c)) => format!("{} {} low. {} goes first, in about {} days.", low.len(), if low.len() == 1 { "product is" } else { "products are" }, p.name, c.floor()),
    };
    Ok(Answer {
        text: first,
        rows: low.iter().take(5).map(|(p, pace, c)| product_line(p, format!("{} left, {pace:.1} a day, {} days to restock", p.on_hand, p.lead_days), format!("{} days", c.floor()))).collect(),
        sources: vec!["Products", "Orders of the last 14 days"],
        action: Some(("Open approvals".into(), "/app/approvals".into())),
        next: vec!["What is not selling?", "How are sales this week?"],
        ..Default::default()
    })
}

async fn slow(ctx: &Ctx) -> Result<Answer> {
    let mut slow: Vec<_> = shelves(ctx).await?.into_iter().filter(|(p, _, c)| p.on_hand > 0 && c.is_none_or(|c| c > 120.0)).collect();
    slow.sort_by_key(|(p, ..)| -(p.on_hand as i64 * p.cost_cents));
    let cash: i64 = slow.iter().map(|(p, ..)| p.on_hand as i64 * p.cost_cents).sum();
    Ok(Answer {
        text: if slow.is_empty() { "Nothing is stuck. No product has more than 120 days of stock.".into() } else { format!("{} products have more than 120 days of stock. They hold {} of your cash.", slow.len(), usd_round(cash)) },
        rows: slow.iter().take(5).map(|(p, pace, c)| product_line(p, format!("{} left, {pace:.1} a day", p.on_hand), c.map_or("No sales".into(), |c| format!("{} days", group(c as u64))))).collect(),
        sources: vec!["Products", "Orders of the last 14 days"],
        action: Some(("See all products".into(), "/app/products?view=over".into())),
        next: vec!["What runs out next?", "What sells best?"],
        ..Default::default()
    })
}

async fn approvals(ctx: &Ctx) -> Result<Answer> {
    let w = waiting(&ctx.db, ctx.store.id).await?;
    let money: i64 = w.iter().map(|d| d.impact_cents).sum();
    Ok(Answer {
        text: match w.len() {
            0 => "Nothing. Every slip is signed or sent back.".into(),
            1 => "One slip needs you.".to_string(),
            n => format!("{n} slips need you, {} of them urgent.", w.iter().filter(|d| d.urgent).count()),
        },
        stats: if w.is_empty() { vec![] } else { vec![("Waiting".into(), w.len().to_string()), ("Money at stake".into(), usd_round(money))] },
        rows: w.iter().take(5).map(|d| Line { title: d.title.clone(), sub: d.summary.clone(), value: if d.urgent { "Urgent".into() } else { String::new() }, link: Some(format!("/app/approvals?slip={}", d.id)), art: None }).collect(),
        sources: vec!["Approvals"],
        action: Some(("Open approvals".into(), "/app/approvals".into())),
        next: vec!["What runs out next?", "How are sales this week?"],
        ..Default::default()
    })
}

async fn refunds(ctx: &Ctx) -> Result<Answer> {
    #[derive(FromQueryResult)]
    struct R {
        reason: String,
        n: i64,
        cents: i64,
    }
    let r: Vec<R> = rows(&ctx.db, "SELECT reason, count(*) AS n, sum(amount_cents)::bigint AS cents FROM refund_requests WHERE store_id = $1 AND created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC", vec![ctx.store.id.into()]).await?;
    let (n, cents): (i64, i64) = (r.iter().map(|r| r.n).sum(), r.iter().map(|r| r.cents).sum());
    Ok(Answer {
        text: match r.first() {
            None => "Nobody asked for a refund in the last 30 days.".into(),
            Some(top) => format!("{n} people asked for {} back in 30 days. The most common reason is \u{201c}{}\u{201d}, {} times.", usd_round(cents), top.reason.to_lowercase(), top.n),
        },
        parts: r.into_iter().map(|r| (r.reason, r.cents)).collect(),
        sources: vec!["Refund requests of the last 30 days"],
        next: vec!["What needs my signature?", "Who are my best customers?"],
        ..Default::default()
    })
}

#[derive(FromQueryResult)]
struct Split {
    name: String,
    cents: i64,
    before: i64,
    orders: i64,
    fee_bps: i32,
}

async fn split(ctx: &Ctx) -> Result<Vec<Split>> {
    Ok(rows(
        &ctx.db,
        "SELECT ch.name, ch.fee_bps, count(o.id) FILTER (WHERE o.placed_at > now() - interval '7 days') AS orders, coalesce(sum(o.total_cents - o.refunded_cents) FILTER (WHERE o.placed_at > now() - interval '7 days'), 0)::bigint AS cents,
                coalesce(sum(o.total_cents - o.refunded_cents) FILTER (WHERE o.placed_at <= now() - interval '7 days'), 0)::bigint AS before
         FROM channels ch LEFT JOIN orders o ON o.channel_id = ch.id AND o.status <> 'cancelled' AND o.placed_at > now() - interval '14 days' WHERE ch.store_id = $1 GROUP BY ch.id ORDER BY cents DESC",
        vec![ctx.store.id.into()],
    )
    .await?)
}

fn moved(now: i64, before: i64) -> String {
    match change(now, before) {
        Some(c) if c > 0.0 => format!("{c:.0}% up on the week before"),
        Some(c) if c < 0.0 => format!("{:.0}% down on the week before", -c),
        Some(_) => "level with the week before".into(),
        None => "with nothing to compare to yet".into(),
    }
}

async fn channels(ctx: &Ctx) -> Result<Answer> {
    let s = split(ctx).await?;
    Ok(Answer {
        text: match s.first() {
            None => "You have no channels yet.".into(),
            Some(c) => format!("{} leads this week with {}, {}.", c.name, usd_round(c.cents), moved(c.cents, c.before)),
        },
        parts: s.iter().filter(|c| c.cents > 0).map(|c| (c.name.clone(), c.cents)).collect(),
        rows: s.iter().map(|c| Line { title: c.name.clone(), sub: format!("{} orders, fees of about {}", c.orders, usd_round(c.cents * c.fee_bps as i64 / 10_000)), value: change(c.cents, c.before).map_or(String::new(), |c| format!("{c:+.0}%")), link: None, art: None }).collect(),
        sources: vec!["Orders of the last 14 days", "Channel fees"],
        action: Some(("Open channels".into(), "/app/channels".into())),
        next: vec!["What sells best?", "What is the forecast for next week?"],
        ..Default::default()
    })
}

async fn best(ctx: &Ctx) -> Result<Answer> {
    #[derive(FromQueryResult)]
    struct B {
        id: Uuid,
        name: String,
        art: String,
        tint: String,
        units: i64,
        cents: i64,
    }
    let b: Vec<B> = rows(&ctx.db, "SELECT p.id, p.name, p.art, p.tint, sum(i.qty)::bigint AS units, sum(i.qty * i.unit_cents)::bigint AS cents FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
         WHERE o.store_id = $1 AND o.status <> 'cancelled' AND o.placed_at > now() - interval '7 days' GROUP BY p.id ORDER BY cents DESC LIMIT 5", vec![ctx.store.id.into()]).await?;
    Ok(Answer {
        text: b.first().map_or("Nothing sold in the last 7 days.".into(), |t| format!("{} brought in the most this week: {} from {} sold.", t.name, usd_round(t.cents), t.units)),
        rows: b.into_iter().map(|b| Line { title: b.name, sub: format!("{} sold", b.units), value: usd_round(b.cents), link: Some(format!("/app/products/{}", b.id)), art: Some((b.art, b.tint)) }).collect(),
        sources: vec!["Orders of the last 7 days"],
        next: vec!["What runs out next?", "Compare my channels"],
        ..Default::default()
    })
}

async fn customers(ctx: &Ctx) -> Result<Answer> {
    #[derive(FromQueryResult)]
    struct C {
        id: Uuid,
        name: String,
        city: String,
        orders: i64,
        cents: i64,
    }
    let c: Vec<C> = rows(&ctx.db, "SELECT c.id, c.name, c.city, count(o.id) AS orders, sum(o.total_cents - o.refunded_cents)::bigint AS cents FROM customers c JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled' WHERE c.store_id = $1 GROUP BY c.id ORDER BY cents DESC LIMIT 5", vec![ctx.store.id.into()]).await?;
    Ok(Answer {
        text: c.first().map_or("Nobody has bought anything yet.".into(), |t| format!("{} has spent the most: {} over {} orders.", t.name, usd_round(t.cents), t.orders)),
        rows: c.into_iter().map(|c| Line { title: c.name, sub: format!("{} orders, {}", c.orders, c.city), value: usd_round(c.cents), link: Some(format!("/app/customers/{}", c.id)), art: None }).collect(),
        sources: vec!["Customers", "All orders"],
        action: Some(("Open customers".into(), "/app/customers".into())),
        next: vec!["Why do people ask for refunds?", "What sells best?"],
        ..Default::default()
    })
}

async fn outlook(ctx: &Ctx) -> Result<Answer> {
    #[derive(FromQueryResult)]
    struct D {
        cents: i64,
    }
    let d: Vec<D> = rows(&ctx.db, "SELECT coalesce(sum(o.total_cents - o.refunded_cents), 0)::bigint AS cents FROM generate_series(0, 27) d LEFT JOIN orders o ON o.store_id = $1 AND o.status <> 'cancelled' AND o.placed_at <= now() - d * interval '1 day' AND o.placed_at > now() - (d + 1) * interval '1 day' GROUP BY d ORDER BY d DESC", vec![ctx.store.id.into()]).await?;
    let (mid, low, high) = forecast::revenue(&d.iter().map(|d| d.cents).collect::<Vec<_>>(), 7);
    let goal = ctx.store.goal_cents;
    Ok(Answer {
        text: format!("The next 7 days should bring about {}. {}", usd_round(mid), if mid >= goal { format!("That is over your goal of {}.", usd_round(goal)) } else { format!("That is {} short of your goal of {}.", usd_round(goal - mid), usd_round(goal)) }),
        stats: vec![("Low".into(), usd_round(low)), ("Likely".into(), usd_round(mid)), ("High".into(), usd_round(high))],
        sources: vec!["Orders of the last 28 days"],
        action: Some(("Open insights".into(), "/app/insights".into())),
        next: vec!["Compare my channels", "What runs out next?"],
        ..Default::default()
    })
}

async fn revenue(ctx: &Ctx) -> Result<Answer> {
    let s = split(ctx).await?;
    let (now, before, orders): (i64, i64, i64) = (s.iter().map(|c| c.cents).sum(), s.iter().map(|c| c.before).sum(), s.iter().map(|c| c.orders).sum());
    let mover = s.iter().max_by_key(|c| (c.cents - c.before).abs()).filter(|c| c.cents != c.before);
    Ok(Answer {
        text: format!("You sold {} in the last 7 days, {}.{}", usd_round(now), moved(now, before), mover.map_or(String::new(), |c| format!(" {} moved the most, by {}.", c.name, usd_round(c.cents - c.before)))),
        stats: vec![("Orders".into(), group(orders as u64)), ("Average order".into(), if orders > 0 { usd_round(now / orders) } else { "$0".into() })],
        parts: s.into_iter().filter(|c| c.cents > 0).map(|c| (c.name, c.cents)).collect(),
        sources: vec!["Orders of the last 14 days"],
        action: Some(("Open insights".into(), "/app/insights".into())),
        next: vec!["What sells best?", "What is the forecast for next week?", "What needs my signature?"],
        ..Default::default()
    })
}

#[derive(Deserialize)]
struct Search {
    #[serde(default)]
    q: String,
}

#[derive(FromQueryResult, Serialize)]
struct Hit {
    id: Uuid,
    title: String,
    sub: String,
}

async fn search(ctx: Ctx, Query(s): Query<Search>) -> Api<Value> {
    let q = s.q.trim().trim_start_matches('#');
    // "FW-1024" finds order 1024.
    let q = q.strip_prefix(&format!("{}-", ctx.store.order_prefix)).unwrap_or(q);
    if q.len() < 2 {
        return Ok(Json(json!({ "orders": [], "products": [], "customers": [] })));
    }
    let q = q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_");
    let v = || vec![ctx.store.id.into(), q.clone().into()];
    let (orders, products, customers) = tokio::try_join!(
        rows::<Hit>(&ctx.db, "SELECT o.id, o.number::text AS title, c.name || ', ' || o.status AS sub FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.store_id = $1 AND (o.number::text LIKE $2 || '%' OR c.name ILIKE '%' || $2 || '%') ORDER BY o.placed_at DESC LIMIT 5", v()),
        rows::<Hit>(&ctx.db, "SELECT id, name AS title, sku AS sub FROM products WHERE store_id = $1 AND (name ILIKE '%' || $2 || '%' OR sku ILIKE '%' || $2 || '%') ORDER BY name LIMIT 5", v()),
        rows::<Hit>(&ctx.db, "SELECT id, name AS title, email AS sub FROM customers WHERE store_id = $1 AND (name ILIKE '%' || $2 || '%' OR email ILIKE '%' || $2 || '%') ORDER BY name LIMIT 5", v()),
    )?;
    Ok(Json(json!({ "orders": orders, "products": products, "customers": customers })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_topic() {
        for (q, t) in [
            ("How are sales this week?", Topic::Revenue),
            ("What runs out next?", Topic::Stock),
            ("What is not selling?", Topic::Slow),
            ("Compare my channels", Topic::Channels),
            ("Why do people ask for refunds?", Topic::Refunds),
            ("What needs my signature?", Topic::Approvals),
            ("What sells best?", Topic::Best),
            ("Who are my best customers?", Topic::Customers),
            ("What is the forecast for next week?", Topic::Forecast),
            ("Where is order #FG-3121?", Topic::Order(3121)),
            ("What is the weather?", Topic::Unknown),
        ] {
            assert_eq!(topic(q), t, "{q}");
        }
    }
}
