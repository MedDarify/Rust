//! The weekly report, its CSV, and a read-only link to share it.
use super::orders::file;
use crate::auth::Ctx;
use crate::core::{csv, forecast, money::{change, usd_round}, roles::Role, secrets};
use crate::db::rows;
use crate::entities::{products, shares, stores};
use crate::error::{self, Api, Result};
use crate::services::agents::daily_sales;
use crate::services::log::{self, Actor};
use crate::state::App;
use axum::extract::{Path, State};
use axum::response::Response;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{Duration, Utc};
use sea_orm::*;
use serde::Serialize;
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/insights", get(show))
        .route("/insights/csv", get(download))
        .route("/insights/share", post(share).delete(unshare))
        .route("/report/{token}", get(shared))
}

#[derive(FromQueryResult, Serialize, Clone)]
struct Channel {
    name: String,
    kind: String,
    now_cents: i64,
    before_cents: i64,
    orders: i64,
    fee_bps: i32,
}

#[derive(Serialize)]
struct Dot {
    id: Uuid,
    name: String,
    category: String,
    margin: f64,
    /// Units sold in 30 days as a share of what was there to sell.
    sell_through: f64,
    revenue_cents: i64,
}

async fn report(db: &DatabaseConnection, store: &stores::Model) -> Result<Value> {
    #[derive(FromQueryResult)]
    struct Day {
        cents: i64,
    }
    let v = || vec![store.id.into()];
    let channels: Vec<Channel> = rows(
        db,
        "SELECT ch.name, ch.kind, ch.fee_bps, coalesce(sum(o.total_cents - o.refunded_cents) FILTER (WHERE o.placed_at > now() - interval '7 days'), 0)::bigint AS now_cents,
                coalesce(sum(o.total_cents - o.refunded_cents) FILTER (WHERE o.placed_at <= now() - interval '7 days'), 0)::bigint AS before_cents, count(o.id) FILTER (WHERE o.placed_at > now() - interval '7 days') AS orders
         FROM channels ch LEFT JOIN orders o ON o.channel_id = ch.id AND o.status <> 'cancelled' AND o.placed_at > now() - interval '14 days' WHERE ch.store_id = $1 GROUP BY ch.id ORDER BY now_cents DESC",
        v(),
    )
    .await?;
    let days: Vec<Day> = rows(
        db,
        "SELECT coalesce(sum(o.total_cents - o.refunded_cents), 0)::bigint AS cents FROM generate_series(0, 27) d LEFT JOIN orders o ON o.store_id = $1 AND o.status <> 'cancelled'
            AND o.placed_at <= now() - d * interval '1 day' AND o.placed_at > now() - (d + 1) * interval '1 day' GROUP BY d ORDER BY d DESC",
        v(),
    )
    .await?;
    let catalog = products::Entity::find().filter(products::Column::StoreId.eq(store.id)).all(db).await?;
    let sold = daily_sales(db, store.id, 30).await?;
    let mut dots: Vec<Dot> = catalog
        .iter()
        .map(|p| {
            let units: i32 = sold.get(&p.id).map_or(0, |d| d.iter().sum());
            Dot {
                id: p.id,
                name: p.name.clone(),
                category: p.category.clone(),
                margin: ((p.price_cents - p.cost_cents) as f64 * 1000.0 / Ord::max(p.price_cents, 1) as f64).round() / 10.0,
                sell_through: (units as f64 * 1000.0 / Ord::max(units + p.on_hand, 1) as f64).round() / 10.0,
                revenue_cents: units as i64 * p.price_cents,
            }
        })
        .collect();
    dots.sort_by_key(|d| -d.revenue_cents);
    let daily: Vec<i64> = days.iter().map(|d| d.cents).collect();
    let (mid, low, high) = forecast::revenue(&daily, 7);
    let (now, before): (i64, i64) = (channels.iter().map(|c| c.now_cents).sum(), channels.iter().map(|c| c.before_cents).sum());
    let to = Utc::now();
    Ok(json!({
        "store": store.name, "from": to - Duration::days(7), "to": to, "now_cents": now, "before_cents": before, "change": change(now, before),
        "channels": channels, "daily": daily, "forecast": { "cents": mid, "low_cents": low, "high_cents": high, "goal_cents": store.goal_cents },
        "findings": findings(&channels, &dots, now, before), "products": dots,
    }))
}

#[derive(Serialize)]
struct Finding {
    agent: &'static str,
    title: String,
    body: String,
}

fn findings(channels: &[Channel], dots: &[Dot], now: i64, before: i64) -> Vec<Finding> {
    let mut out = Vec::new();
    if let Some(c) = channels.iter().max_by_key(|c| (c.now_cents - c.before_cents).abs()).filter(|c| c.now_cents != c.before_cents) {
        let d = c.now_cents - c.before_cents;
        let share = if now != before { format!(" The whole store moved by {}.", usd_round(now - before)) } else { String::new() };
        out.push(Finding { agent: "pricing", title: format!("{} moved the most, {} by {}", c.name, if d > 0 { "up" } else { "down" }, usd_round(d.abs())), body: format!("It brought in {} from {} orders.{share}", usd_round(c.now_cents), c.orders) });
    }
    let fast: Vec<&str> = dots.iter().filter(|d| d.margin >= 60.0 && d.sell_through >= 60.0).take(3).map(|d| d.name.as_str()).collect();
    if !fast.is_empty() {
        out.push(Finding { agent: "stock", title: format!("{} sell fast at a good margin", fast.join(", ")), body: "Keep these in stock before anything else: running out here costs the most.".into() });
    }
    if let Some(d) = dots.iter().filter(|d| d.sell_through < 25.0).max_by(|a, b| a.margin.total_cmp(&b.margin)) {
        out.push(Finding { agent: "pricing", title: format!("{} has room for a lower price", d.name), body: format!("Only {:.0}% of it sold in 30 days, and its margin is {:.0}%.", d.sell_through, d.margin) });
    }
    if let Some(c) = channels.iter().filter(|c| c.now_cents > 0).max_by_key(|c| c.fee_bps).filter(|c| c.fee_bps > 0) {
        out.push(Finding { agent: "pricing", title: format!("{} fees took about {}", c.name, usd_round(c.now_cents * c.fee_bps as i64 / 10_000)), body: format!("It is your most costly channel, at {:.1}% of each sale.", c.fee_bps as f64 / 100.0) });
    }
    out
}

async fn show(ctx: Ctx) -> Api<Value> {
    let mut r = report(&ctx.db, &ctx.store).await?;
    r["shared"] = json!(shares::Entity::find().filter(shares::Column::StoreId.eq(ctx.store.id)).filter(shares::Column::ExpiresAt.gt(Utc::now())).count(&ctx.db).await?);
    Ok(Json(r))
}

async fn download(ctx: Ctx) -> Result<Response> {
    let r = report(&ctx.db, &ctx.store).await?;
    let money = |v: &Value| format!("{:.2}", v.as_i64().unwrap_or(0) as f64 / 100.0);
    let mut out = csv::line(&["channel", "this week", "week before", "orders"].map(String::from));
    for c in r["channels"].as_array().into_iter().flatten() {
        out += &csv::line(&[c["name"].as_str().unwrap_or("").into(), money(&c["now_cents"]), money(&c["before_cents"]), c["orders"].to_string()]);
    }
    out.push('\n');
    out += &csv::line(&["product", "margin %", "sold in 30 days %", "revenue in 30 days"].map(String::from));
    for p in r["products"].as_array().into_iter().flatten() {
        out += &csv::line(&[p["name"].as_str().unwrap_or("").into(), p["margin"].to_string(), p["sell_through"].to_string(), money(&p["revenue_cents"])]);
    }
    Ok(file("weekly-report.csv", out))
}

/// Saves the report as it is now. The link shows this copy, never live data.
async fn share(ctx: Ctx) -> Api<Value> {
    ctx.need(Role::Admin)?;
    let (token, token_hash) = secrets::token();
    let now = Utc::now();
    let payload = report(&ctx.db, &ctx.store).await?;
    shares::ActiveModel { id: Set(Uuid::new_v4()), store_id: Set(ctx.store.id), token_hash: Set(token_hash), payload: Set(payload), expires_at: Set(now + Duration::days(14)), created_at: Set(now) }.insert(&ctx.db).await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "shared", "The weekly report, for 14 days", Some("/app/insights".into()), None).await?;
    Ok(Json(json!({ "path": format!("/report/{token}") })))
}

async fn unshare(ctx: Ctx) -> Api<Value> {
    ctx.need(Role::Admin)?;
    let n = shares::Entity::delete_many().filter(shares::Column::StoreId.eq(ctx.store.id)).exec(&ctx.db).await?.rows_affected;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "removed", format!("{n} report links"), Some("/app/insights".into()), None).await?;
    Ok(Json(json!({ "removed": n })))
}

async fn shared(State(app): State<App>, Path(token): Path<String>) -> Api<Value> {
    let s = shares::Entity::find()
        .filter(shares::Column::TokenHash.eq(secrets::hash_token(&token)))
        .filter(shares::Column::ExpiresAt.gt(Utc::now()))
        .one(&app.db)
        .await?
        .ok_or_else(|| error::missing("report"))?;
    Ok(Json(s.payload))
}
