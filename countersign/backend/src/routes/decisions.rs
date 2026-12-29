//! The approvals queue.
use crate::auth::Ctx;
use crate::core::{agents::Check, forecast, roles::Role};
use crate::db;
use crate::entities::{decisions, products};
use crate::error::{self, Api, Body, Query, Result};
use crate::services::decisions::{self as service, Edits};
use crate::services::log::Actor;
use crate::services::agents as runner;
use crate::state::App;
use axum::extract::Path;
use axum::routing::{get, post};
use axum::{Json, Router};
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/decisions", get(list))
        .route("/decisions/sign-safe", post(sign_safe))
        .route("/decisions/{id}", get(one))
        .route("/decisions/{id}/approve", post(approve))
        .route("/decisions/{id}/reject", post(reject))
        .route("/decisions/{id}/undo", post(undo))
}

/// A slip as the browser sees it.
#[derive(Serialize)]
pub struct Slip {
    #[serde(flatten)]
    slip: decisions::Model,
    fits: bool,
    /// Drawing and colour of the product, when the slip is about one.
    art: Option<Art>,
}
#[derive(Serialize, Clone)]
struct Art {
    art: String,
    tint: String,
}

fn fits(d: &decisions::Model) -> bool {
    serde_json::from_value::<Vec<Check>>(d.checks.clone()).is_ok_and(|c| c.iter().all(|c| c.pass))
}

pub async fn dress(db: &impl ConnectionTrait, slips: Vec<decisions::Model>) -> Result<Vec<Slip>, DbErr> {
    let ids: Vec<Uuid> = slips.iter().filter_map(|d| d.subject_id).collect();
    let art = products::Entity::find().filter(products::Column::Id.is_in(ids)).all(db).await?;
    Ok(slips
        .into_iter()
        .map(|d| Slip {
            fits: fits(&d),
            art: art.iter().find(|p| Some(p.id) == d.subject_id).map(|p| Art { art: p.art.clone(), tint: p.tint.clone() }),
            slip: d,
        })
        .collect())
}

/// Most pressing first: urgent ones, then the most money at stake.
pub async fn waiting(db: &impl ConnectionTrait, store: Uuid) -> Result<Vec<decisions::Model>, DbErr> {
    decisions::Entity::find()
        .filter(decisions::Column::StoreId.eq(store))
        .filter(decisions::Column::Status.eq("waiting"))
        .order_by_desc(decisions::Column::Urgent)
        .order_by_desc(decisions::Column::ImpactCents)
        .all(db)
        .await
}

#[derive(Deserialize)]
struct Filter {
    #[serde(default)]
    done: bool,
}

async fn list(ctx: Ctx, Query(f): Query<Filter>) -> Api<Vec<Slip>> {
    let slips = if f.done {
        decisions::Entity::find()
            .filter(decisions::Column::StoreId.eq(ctx.store.id))
            .filter(decisions::Column::DecidedAt.is_not_null())
            .order_by_desc(decisions::Column::DecidedAt)
            .limit(60)
            .all(&ctx.db)
            .await?
    } else {
        waiting(&ctx.db, ctx.store.id).await?
    };
    Ok(Json(dress(&ctx.db, slips).await?))
}

async fn one(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    let d = decisions::Entity::find_by_id(id).filter(decisions::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("slip"))?;
    let mut more = json!({});
    if matches!(d.kind.as_str(), "reorder" | "price") {
        if let Some(p) = products::Entity::find_by_id(d.subject_id.unwrap_or_default()).filter(products::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await? {
            let sold = runner::daily_sales(&ctx.db, ctx.store.id, 14).await?;
            let daily = sold.get(&p.id).cloned().unwrap_or_else(|| vec![0; 14]);
            let pace = forecast::pace(&daily);
            // Units already ordered are assumed to land halfway through a full wait.
            let coming: Vec<(i64, i32)> = if d.status == "waiting" && p.inbound > 0 { vec![(Ord::max(p.lead_days as i64 / 2, 1), p.inbound)] } else { vec![] };
            more = json!({ "product": p, "pace": pace, "daily": daily, "shelf": { "on_hand": p.on_hand, "pace": pace, "without": forecast::shelf(p.on_hand, pace, &coming, 28), "coming": coming } });
        }
    }
    let slip = dress(&ctx.db, vec![d]).await?.remove(0);
    Ok(Json(json!({ "slip": slip, "more": more, "undo_hours": service::UNDO_HOURS })))
}

async fn approve(ctx: Ctx, Path(id): Path<Uuid>, Body(edits): Body<Edits>) -> Api<Slip> {
    ctx.need(Role::Approver)?;
    let tx = ctx.db.begin().await?;
    let d = service::approve(&tx, ctx.store.id, id, &Actor::from(&ctx), edits).await?;
    tx.commit().await?;
    Ok(Json(dress(&ctx.db, vec![d]).await?.remove(0)))
}

#[derive(Deserialize)]
struct Reason {
    reason: String,
}

async fn reject(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<Reason>) -> Api<Slip> {
    ctx.need(Role::Approver)?;
    let tx = ctx.db.begin().await?;
    let d = service::reject(&tx, ctx.store.id, id, &Actor::from(&ctx), &b.reason).await?;
    tx.commit().await?;
    Ok(Json(dress(&ctx.db, vec![d]).await?.remove(0)))
}

async fn undo(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Slip> {
    ctx.need(Role::Approver)?;
    let tx = ctx.db.begin().await?;
    let d = service::undo(&tx, ctx.store.id, id, &Actor::from(&ctx)).await?;
    tx.commit().await?;
    Ok(Json(dress(&ctx.db, vec![d]).await?.remove(0)))
}

/// Signs every waiting slip that passes all its guardrail checks.
async fn sign_safe(ctx: Ctx) -> Api<Value> {
    ctx.need(Role::Approver)?;
    let (mut signed, mut failed) = (0, 0);
    for d in waiting(&ctx.db, ctx.store.id).await?.into_iter().filter(|d| fits(d)) {
        let tx = ctx.db.begin().await?;
        match service::approve(&tx, ctx.store.id, d.id, &Actor::from(&ctx), Edits::default()).await {
            Ok(_) => {
                tx.commit().await?;
                signed += 1;
            }
            Err(e) => {
                tracing::warn!(error = e.message, "could not sign");
                tx.rollback().await?;
                failed += 1;
            }
        }
    }
    Ok(Json(json!({ "signed": signed, "failed": failed, "left": db::number(&ctx.db, "SELECT count(*) AS n FROM decisions WHERE store_id = $1 AND status = 'waiting'", vec![ctx.store.id.into()]).await? })))
}
