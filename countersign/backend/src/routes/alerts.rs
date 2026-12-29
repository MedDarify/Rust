//! Alerts, and the bell in the header.
use super::decisions::waiting;
use crate::auth::Ctx;
use crate::core::roles::Role;
use crate::entities::alerts;
use crate::error::{self, Api};
use crate::services::log::{self, Actor};
use crate::state::App;
use axum::extract::Path;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use sea_orm::*;
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new().route("/alerts", get(list)).route("/alerts/{id}/resolve", post(resolve)).route("/bell", get(bell).post(seen))
}

async fn open(ctx: &Ctx) -> Result<Vec<alerts::Model>, DbErr> {
    let mut a = alerts::Entity::find().filter(alerts::Column::StoreId.eq(ctx.store.id)).filter(alerts::Column::ResolvedAt.is_null()).order_by_desc(alerts::Column::CreatedAt).all(&ctx.db).await?;
    a.sort_by_key(|a| ["critical", "warning", "info"].iter().position(|s| *s == a.severity));
    Ok(a)
}

async fn list(ctx: Ctx) -> Api<Value> {
    let closed = alerts::Entity::find()
        .filter(alerts::Column::StoreId.eq(ctx.store.id))
        .filter(alerts::Column::ResolvedAt.is_not_null())
        .order_by_desc(alerts::Column::ResolvedAt)
        .limit(20)
        .all(&ctx.db)
        .await?;
    Ok(Json(json!({ "open": open(&ctx).await?, "closed": closed })))
}

async fn resolve(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    let a = alerts::Entity::find_by_id(id)
        .filter(alerts::Column::StoreId.eq(ctx.store.id))
        .filter(alerts::Column::ResolvedAt.is_null())
        .one(&ctx.db)
        .await?
        .ok_or_else(|| error::missing("alert"))?;
    let title = a.title.clone();
    let link = a.link.clone();
    let mut a = a.into_active_model();
    a.resolved_at = Set(Some(Utc::now()));
    a.update(&ctx.db).await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "closed", format!("Alert: {title}"), link, None).await?;
    Ok(Json(json!({ "ok": true })))
}

/// New slips and alerts since this person last opened the bell. Follows their own settings.
async fn bell(ctx: Ctx) -> Api<Value> {
    let member = ctx.member.as_ref().ok_or_else(error::forbidden)?;
    let wants = |k: &str| member.prefs[k].as_bool().unwrap_or(true);
    let slips = waiting(&ctx.db, ctx.store.id).await?;
    let alerts = open(&ctx).await?;
    let mut items: Vec<(chrono::DateTime<Utc>, Value)> = Vec::new();
    if wants("slips") {
        items.extend(slips.iter().map(|d| (d.created_at, json!({ "id": d.id, "kind": "slip", "agent": d.agent, "title": d.title, "body": d.summary, "urgent": d.urgent, "link": format!("/app/approvals?slip={}", d.id), "at": d.created_at, "new": d.created_at > member.seen_at }))));
    }
    if wants("alerts") {
        items.extend(alerts.iter().map(|a| (a.created_at, json!({ "id": a.id, "kind": "alert", "title": a.title, "body": a.body, "urgent": a.severity == "critical", "link": a.link, "at": a.created_at, "new": a.created_at > member.seen_at }))));
    }
    items.sort_by_key(|i| std::cmp::Reverse(i.0));
    let new = items.iter().filter(|i| i.1["new"] == true).count();
    Ok(Json(json!({ "items": items.into_iter().map(|i| i.1).take(40).collect::<Vec<_>>(), "new": new, "waiting": slips.len(), "alerts": alerts.iter().filter(|a| a.severity != "info").count() })))
}

async fn seen(ctx: Ctx) -> Api<Value> {
    if let Some(m) = ctx.member {
        let mut m = m.into_active_model();
        m.seen_at = Set(Utc::now());
        m.update(&ctx.db).await?;
    }
    Ok(Json(json!({ "ok": true })))
}
