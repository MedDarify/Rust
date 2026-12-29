use crate::auth::Ctx;
use crate::core::{money::change, roles::Role};
use crate::db::{row, rows};
use crate::entities::channels;
use crate::error::{self, Api, Body, Result};
use crate::services::log::{self, Actor};
use crate::services::stores as service;
use crate::state::App;
use axum::extract::Path;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/channels", get(list).post(connect))
        .route("/channels/{id}", get(one).patch(update).delete(disconnect))
        .route("/channels/{id}/sync", post(sync))
}

#[derive(FromQueryResult, Serialize)]
struct Stats {
    orders: i64,
    revenue_cents: i64,
    before_cents: i64,
    fee_cents: i64,
    refunds: i64,
}

async fn stats(ctx: &Ctx, c: &channels::Model) -> Result<Value> {
    let s: Stats = row(
        &ctx.db,
        "SELECT count(*) FILTER (WHERE new) AS orders, coalesce(sum(net) FILTER (WHERE new), 0)::bigint AS revenue_cents, coalesce(sum(net) FILTER (WHERE NOT new), 0)::bigint AS before_cents,
                (coalesce(sum(net) FILTER (WHERE new), 0) * $2 / 10000)::bigint AS fee_cents, count(*) FILTER (WHERE new AND refunded_cents > 0) AS refunds
         FROM (SELECT refunded_cents, total_cents - refunded_cents AS net, placed_at > now() - interval '30 days' AS new FROM orders WHERE channel_id = $1 AND status <> 'cancelled' AND placed_at > now() - interval '60 days') t",
        vec![c.id.into(), c.fee_bps.into()],
    )
    .await?
    .ok_or_else(|| error::missing("channel"))?;
    Ok(json!({ "orders": s.orders, "revenue_cents": s.revenue_cents, "change": change(s.revenue_cents, s.before_cents), "fee_cents": s.fee_cents, "refunds": s.refunds }))
}

async fn list(ctx: Ctx) -> Api<Value> {
    let have = channels::Entity::find().filter(channels::Column::StoreId.eq(ctx.store.id)).all(&ctx.db).await?;
    let mut out = Vec::new();
    for c in &have {
        out.push(json!({ "channel": c, "stats": stats(&ctx, c).await? }));
    }
    out.sort_by_key(|v| -v["stats"]["revenue_cents"].as_i64().unwrap_or(0));
    let more: Vec<Value> = service::CHANNELS.iter().filter(|k| !have.iter().any(|c| c.kind == k.0)).map(|k| json!({ "kind": k.0, "name": k.1, "fee_bps": k.2 })).collect();
    Ok(Json(json!({ "channels": out, "available": more })))
}

async fn find(ctx: &Ctx, id: Uuid) -> Result<channels::Model> {
    channels::Entity::find_by_id(id).filter(channels::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("channel"))
}

async fn one(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    #[derive(FromQueryResult, Serialize)]
    struct Day {
        cents: i64,
        before_cents: i64,
    }
    #[derive(FromQueryResult, Serialize)]
    struct Listing {
        id: Uuid,
        name: String,
        art: String,
        tint: String,
        price_cents: i64,
        on_hand: i32,
        units: i64,
        revenue_cents: i64,
        profit_cents: i64,
    }
    let c = find(&ctx, id).await?;
    let days: Vec<Day> = rows(
        &ctx.db,
        "SELECT coalesce(sum(total_cents) FILTER (WHERE placed_at > now() - (d + 1) * interval '1 day'), 0)::bigint AS cents, coalesce(sum(total_cents) FILTER (WHERE placed_at <= now() - 30 * interval '1 day'), 0)::bigint AS before_cents
         FROM generate_series(0, 29) d LEFT JOIN orders o ON o.channel_id = $1 AND o.status <> 'cancelled'
            AND ((o.placed_at <= now() - d * interval '1 day' AND o.placed_at > now() - (d + 1) * interval '1 day') OR (o.placed_at <= now() - (d + 30) * interval '1 day' AND o.placed_at > now() - (d + 31) * interval '1 day'))
         GROUP BY d ORDER BY d DESC",
        vec![id.into()],
    )
    .await?;
    let listings: Vec<Listing> = rows(
        &ctx.db,
        "SELECT p.id, p.name, p.art, p.tint, p.price_cents, p.on_hand, sum(i.qty)::bigint AS units, sum(i.qty * i.unit_cents)::bigint AS revenue_cents,
                (sum(i.qty * i.unit_cents) * (10000 - $2) / 10000 - sum(i.qty * p.cost_cents))::bigint AS profit_cents
         FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
         WHERE o.channel_id = $1 AND o.status <> 'cancelled' AND o.placed_at > now() - interval '30 days' GROUP BY p.id ORDER BY revenue_cents DESC",
        vec![id.into(), c.fee_bps.into()],
    )
    .await?;
    let s = stats(&ctx, &c).await?;
    Ok(Json(json!({ "channel": c, "stats": s, "days": days, "listings": listings })))
}

#[derive(Deserialize)]
struct Connect {
    kind: String,
}

async fn connect(ctx: Ctx, Body(b): Body<Connect>) -> Api<channels::Model> {
    ctx.need(Role::Admin)?;
    let have = channels::Entity::find().filter(channels::Column::StoreId.eq(ctx.store.id)).filter(channels::Column::Kind.eq(&b.kind)).count(&ctx.db).await?;
    if have > 0 {
        return Err(error::conflict("This channel is already connected."));
    }
    let c = service::channel(ctx.store.id, &b.kind).ok_or_else(|| error::field("kind", "Pick a channel from the list."))?.insert(&ctx.db).await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "connected", c.name.clone(), Some(format!("/app/channels/{}", c.id)), None).await?;
    Ok(Json(c))
}

#[derive(Deserialize)]
struct Patch {
    fee_bps: Option<i32>,
    buffer_units: Option<i32>,
    sync_stock: Option<bool>,
}

async fn update(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<Patch>) -> Api<channels::Model> {
    ctx.need(Role::Admin)?;
    let old = find(&ctx, id).await?;
    let mut c = old.clone().into_active_model();
    if let Some(v) = b.fee_bps {
        if !(0..=5000).contains(&v) {
            return Err(error::field("fee_bps", "Enter a fee from 0 to 50%."));
        }
        c.fee_bps = Set(v);
    }
    if let Some(v) = b.buffer_units {
        if !(0..=10_000).contains(&v) {
            return Err(error::field("buffer_units", "Enter 0 to 10,000 units."));
        }
        c.buffer_units = Set(v);
    }
    if let Some(v) = b.sync_stock {
        c.sync_stock = Set(v);
    }
    let new = c.update(&ctx.db).await?;
    if new != old {
        log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "changed", format!("Settings of {}", new.name), Some(format!("/app/channels/{id}")), None).await?;
    }
    Ok(Json(new))
}

/// Marks the channel as synced. A real connection to the marketplace goes here, see README.
async fn sync(ctx: Ctx, Path(id): Path<Uuid>) -> Api<channels::Model> {
    ctx.need(Role::Approver)?;
    let mut c = find(&ctx, id).await?.into_active_model();
    c.status = Set("connected".into());
    c.error = Set(None);
    c.last_sync_at = Set(Some(Utc::now()));
    let c = c.update(&ctx.db).await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "synced", c.name.clone(), Some(format!("/app/channels/{id}")), None).await?;
    crate::services::agents::run(&ctx.db, ctx.store.id, None).await?;
    Ok(Json(c))
}

async fn disconnect(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    ctx.need(Role::Admin)?;
    let c = find(&ctx, id).await?;
    let orders = crate::entities::orders::Entity::find().filter(crate::entities::orders::Column::ChannelId.eq(id)).count(&ctx.db).await?;
    if orders > 0 {
        // Its orders are part of your books, so the channel stays and just stops.
        let mut c = c.into_active_model();
        c.status = Set("disconnected".into());
        c.error = Set(None);
        let c = c.update(&ctx.db).await?;
        log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "disconnected", c.name, Some(format!("/app/channels/{id}")), None).await?;
        return Ok(Json(json!({ "removed": false })));
    }
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "disconnected", c.name.clone(), None, None).await?;
    c.delete(&ctx.db).await?;
    Ok(Json(json!({ "removed": true })))
}
