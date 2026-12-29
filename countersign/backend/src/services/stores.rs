//! Opening a store and giving it its five agents.
use crate::core::agents::KINDS;
use crate::entities::{agents, channels, members, stores};
use chrono::Utc;
use sea_orm::*;
use serde_json::json;
use uuid::Uuid;

/// Kind, shown name and usual fee in hundredths of a percent.
pub const CHANNELS: [(&str, &str, i32); 5] = [
    ("online", "Online store", 290),
    ("amazon", "Amazon", 1500),
    ("tiktok", "TikTok Shop", 800),
    ("assistants", "AI assistants", 400),
    ("wholesale", "Wholesale", 0),
];

pub async fn open(db: &impl ConnectionTrait, name: &str, owner: Uuid) -> Result<stores::Model, DbErr> {
    let now = Utc::now();
    let prefix: String = name.split_whitespace().filter_map(|w| w.chars().find(|c| c.is_ascii_alphabetic())).take(2).collect::<String>().to_uppercase();
    let store = stores::ActiveModel {
        id: Set(Uuid::new_v4()),
        name: Set(name.into()),
        order_prefix: Set(if prefix.is_empty() { "CS".into() } else { prefix }),
        plan: Set("starter".into()),
        onboarded: Set(false),
        goal_cents: Set(1_000_000),
        next_order: Set(1001),
        created_at: Set(now),
    }
    .insert(db)
    .await?;
    add_member(db, store.id, owner, "owner").await?;
    // Agents start careful: nothing runs alone until someone allows it.
    agents::Entity::insert_many(KINDS.map(|kind| {
        let (amount, percent, sure) = match kind {
            "stock" => (500_000, 0, 70),
            "pricing" => (0, 12, 65),
            "care" => (7_500, 0, 65),
            "risk" => (50_000, 0, 75),
            _ => (0, 0, 70),
        };
        agents::ActiveModel {
            id: Set(Uuid::new_v4()),
            store_id: Set(store.id),
            kind: Set(kind.into()),
            paused: Set(false),
            auto_approve: Set(false),
            amount_limit_cents: Set(amount),
            percent_limit: Set(percent),
            min_confidence: Set(sure),
            last_run_at: Set(None),
        }
    }))
    .exec(db)
    .await?;
    Ok(store)
}

pub async fn add_member(db: &impl ConnectionTrait, store: Uuid, user: Uuid, role: &str) -> Result<members::Model, DbErr> {
    let now = Utc::now();
    members::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(store),
        user_id: Set(user),
        role: Set(role.into()),
        prefs: Set(json!({ "slips": true, "alerts": true })),
        seen_at: Set(now),
        created_at: Set(now),
    }
    .insert(db)
    .await
}

pub fn channel(store: Uuid, kind: &str) -> Option<channels::ActiveModel> {
    let (kind, name, fee) = CHANNELS.into_iter().find(|c| c.0 == kind)?;
    Some(channels::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(store),
        kind: Set(kind.into()),
        name: Set(name.into()),
        status: Set("connected".into()),
        fee_bps: Set(fee),
        sync_stock: Set(true),
        buffer_units: Set(if kind == "online" { 0 } else { 5 }),
        error: Set(None),
        last_sync_at: Set(Some(Utc::now())),
        created_at: Set(Utc::now()),
    })
}
