//! The work log: every change by a person or an agent ends up here.
use crate::auth::Ctx;
use crate::entities::activities;
use chrono::Utc;
use sea_orm::*;
use uuid::Uuid;

#[derive(Clone)]
pub struct Actor {
    pub kind: &'static str,
    pub name: String,
}

impl Actor {
    pub fn agent(kind: &str) -> Self {
        Self { kind: "agent", name: kind.into() }
    }
}

impl From<&Ctx> for Actor {
    fn from(c: &Ctx) -> Self {
        Self { kind: "person", name: c.name.clone() }
    }
}

pub async fn write(
    db: &impl ConnectionTrait,
    store: Uuid,
    actor: &Actor,
    action: &str,
    detail: impl Into<String>,
    link: Option<String>,
    decision: Option<Uuid>,
) -> Result<(), DbErr> {
    activities::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(store),
        actor_kind: Set(actor.kind.into()),
        actor: Set(actor.name.clone()),
        action: Set(action.into()),
        detail: Set(detail.into()),
        link: Set(link),
        decision_id: Set(decision),
        created_at: Set(Utc::now()),
    }
    .insert(db)
    .await?;
    Ok(())
}
