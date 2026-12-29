use crate::auth::Ctx;
use crate::core::{agents::KINDS, roles::Role};
use crate::db::{row, rows};
use crate::entities::{activities, agents, decisions};
use crate::error::{self, Api, Body, Result};
use crate::services::agents::{self as runner, Report};
use crate::services::log::{self, Actor};
use crate::state::App;
use axum::extract::Path;
use axum::routing::{get, post};
use axum::{Json, Router};
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/agents", get(list))
        .route("/agents/run", post(run_all))
        .route("/agents/{kind}", get(one).patch(update))
        .route("/agents/{kind}/run", post(run_one))
}

#[derive(FromQueryResult, Serialize)]
struct Stats {
    /// Lines in the work log in the last 7 days.
    tasks: i64,
    waiting: i64,
    signed: i64,
    alone: i64,
    rejected: i64,
    /// Money its signed slips protected or won back in 30 days.
    impact_cents: i64,
}

async fn stats(ctx: &Ctx, kind: &str) -> Result<Option<Stats>, DbErr> {
    row(
        &ctx.db,
        "SELECT (SELECT count(*) FROM activities WHERE store_id = $1 AND actor_kind = 'agent' AND actor = $2 AND created_at > now() - interval '7 days') AS tasks,
                count(*) FILTER (WHERE status = 'waiting') AS waiting,
                count(*) FILTER (WHERE status = 'approved' AND decided_at > now() - interval '30 days') AS signed,
                count(*) FILTER (WHERE status = 'auto_approved' AND decided_at > now() - interval '30 days') AS alone,
                count(*) FILTER (WHERE status = 'rejected' AND decided_at > now() - interval '30 days') AS rejected,
                coalesce(sum(impact_cents) FILTER (WHERE status IN ('approved', 'auto_approved') AND decided_at > now() - interval '30 days'), 0)::bigint AS impact_cents
         FROM decisions WHERE store_id = $1 AND agent = $2",
        vec![ctx.store.id.into(), kind.into()],
    )
    .await
}

async fn list(ctx: Ctx) -> Api<Vec<Value>> {
    let mut all = agents::Entity::find().filter(agents::Column::StoreId.eq(ctx.store.id)).all(&ctx.db).await?;
    all.sort_by_key(|a| KINDS.iter().position(|k| *k == a.kind));
    let mut out = Vec::new();
    for a in all {
        let s = stats(&ctx, &a.kind).await?;
        out.push(json!({ "agent": a, "stats": s }));
    }
    Ok(Json(out))
}

async fn find(ctx: &Ctx, kind: &str) -> Result<agents::Model> {
    agents::Entity::find().filter(agents::Column::StoreId.eq(ctx.store.id)).filter(agents::Column::Kind.eq(kind)).one(&ctx.db).await?.ok_or_else(|| error::missing("agent"))
}

async fn one(ctx: Ctx, Path(kind): Path<String>) -> Api<Value> {
    #[derive(FromQueryResult, Serialize)]
    struct Day {
        ago: i32,
        n: i64,
    }
    let a = find(&ctx, &kind).await?;
    let log = activities::Entity::find()
        .filter(activities::Column::StoreId.eq(ctx.store.id))
        .filter(activities::Column::ActorKind.eq("agent"))
        .filter(activities::Column::Actor.eq(&kind))
        .order_by_desc(activities::Column::CreatedAt)
        .limit(30)
        .all(&ctx.db)
        .await?;
    let slips = decisions::Entity::find()
        .filter(decisions::Column::StoreId.eq(ctx.store.id))
        .filter(decisions::Column::Agent.eq(&kind))
        .order_by_desc(decisions::Column::CreatedAt)
        .limit(20)
        .all(&ctx.db)
        .await?;
    let days: Vec<Day> = rows(
        &ctx.db,
        "SELECT d AS ago, count(a.id) AS n FROM generate_series(0, 6) d LEFT JOIN activities a ON a.store_id = $1 AND a.actor_kind = 'agent' AND a.actor = $2
            AND a.created_at <= now() - d * interval '1 day' AND a.created_at > now() - (d + 1) * interval '1 day' GROUP BY d ORDER BY d DESC",
        vec![ctx.store.id.into(), kind.clone().into()],
    )
    .await?;
    Ok(Json(json!({ "agent": a, "stats": stats(&ctx, &kind).await?, "log": log, "slips": slips, "days": days })))
}

#[derive(Deserialize)]
struct Patch {
    paused: Option<bool>,
    auto_approve: Option<bool>,
    amount_limit_cents: Option<i64>,
    percent_limit: Option<i32>,
    min_confidence: Option<i32>,
}

async fn update(ctx: Ctx, Path(kind): Path<String>, Body(b): Body<Patch>) -> Api<agents::Model> {
    ctx.need(Role::Admin)?;
    let old = find(&ctx, &kind).await?;
    let mut a = old.clone().into_active_model();
    if let Some(v) = b.paused {
        a.paused = Set(v);
    }
    if let Some(v) = b.auto_approve {
        a.auto_approve = Set(v);
    }
    if let Some(v) = b.amount_limit_cents {
        if !(0..=1_000_000_000).contains(&v) {
            return Err(error::field("amount_limit_cents", "Enter a limit of zero or more."));
        }
        a.amount_limit_cents = Set(v);
    }
    if let Some(v) = b.percent_limit {
        if !(0..=90).contains(&v) {
            return Err(error::field("percent_limit", "Enter 0 to 90."));
        }
        a.percent_limit = Set(v);
    }
    if let Some(v) = b.min_confidence {
        if !(0..=100).contains(&v) {
            return Err(error::field("min_confidence", "Enter 0 to 100."));
        }
        a.min_confidence = Set(v);
    }
    let new = a.update(&ctx.db).await?;
    if new != old {
        let verb = match (old.paused, new.paused) {
            (false, true) => "paused",
            (true, false) => "resumed",
            _ => "changed",
        };
        let what = if verb == "changed" { "Guardrails of the" } else { "The" };
        log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), verb, format!("{what} {kind} agent"), Some(format!("/app/agents/{kind}")), None).await?;
    }
    Ok(Json(new))
}

async fn run_all(ctx: Ctx) -> Api<Report> {
    ctx.need(Role::Approver)?;
    Ok(Json(runner::run(&ctx.db, ctx.store.id, None).await?))
}

async fn run_one(ctx: Ctx, Path(kind): Path<String>) -> Api<Report> {
    ctx.need(Role::Approver)?;
    if find(&ctx, &kind).await?.paused {
        return Err(error::conflict("This agent is paused. Resume it first."));
    }
    Ok(Json(runner::run(&ctx.db, ctx.store.id, Some(&kind)).await?))
}
