//! Slips. An agent raises one, a person (or a guardrail) signs it, and signing does the work.
use super::log::{self, Actor};
use super::orders as order_service;
use crate::core::agents::Proposal;
use crate::core::money::usd;
use crate::entities::{decisions, products, purchase_orders, refund_requests};
use crate::error::{self, Result};
use chrono::{Duration, Utc};
use sea_orm::sea_query::Expr;
use sea_orm::*;
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

/// A signature can be taken back for this long.
pub const UNDO_HOURS: i64 = 24;

/// Changes a person made before signing.
#[derive(Default, Deserialize)]
pub struct Edits {
    pub quantity: Option<i32>,
    pub price_cents: Option<i64>,
    pub amount_cents: Option<i64>,
    pub description: Option<String>,
}

pub async fn raise(db: &impl ConnectionTrait, store: Uuid, agent: &str, p: Proposal) -> Result<decisions::Model, DbErr> {
    decisions::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(store),
        agent: Set(agent.into()),
        kind: Set(p.kind.into()),
        title: Set(p.title),
        summary: Set(p.summary),
        subject_id: Set(p.subject),
        urgent: Set(p.urgent),
        amount_cents: Set(p.amount),
        impact_cents: Set(p.impact),
        confidence: Set(p.confidence),
        payload: Set(p.payload),
        checks: Set(json!(p.checks)),
        reasoning: Set(json!(p.reasoning)),
        status: Set("waiting".into()),
        undo: Set(None),
        reject_reason: Set(None),
        decided_by: Set(None),
        decided_at: Set(None),
        created_at: Set(Utc::now()),
    }
    .insert(db)
    .await
}

pub async fn find(db: &impl ConnectionTrait, store: Uuid, id: Uuid) -> Result<decisions::Model> {
    decisions::Entity::find_by_id(id)
        .filter(decisions::Column::StoreId.eq(store))
        .lock_exclusive()
        .one(db)
        .await?
        .ok_or_else(|| error::missing("slip"))
}

fn waiting(d: &decisions::Model) -> Result<()> {
    if d.status == "waiting" {
        return Ok(());
    }
    Err(error::conflict(format!("{} already dealt with this slip.", d.decided_by.as_deref().unwrap_or("Someone"))))
}

fn int(v: &Value, key: &str) -> i64 {
    v[key].as_i64().unwrap_or(0)
}

/// Signs a slip and does what it says, all or nothing.
pub async fn approve(tx: &DatabaseTransaction, store: Uuid, id: Uuid, actor: &Actor, edits: Edits) -> Result<decisions::Model> {
    let d = find(tx, store, id).await?;
    waiting(&d)?;
    let mut payload = d.payload.clone();
    let mut amount = d.amount_cents;
    let link = link(&d);
    let (undo, note) = match d.kind.as_str() {
        "reorder" => {
            let qty = edits.quantity.unwrap_or(int(&payload, "quantity") as i32);
            if !(1..=100_000).contains(&qty) {
                return Err(error::field("quantity", "Enter a quantity from 1 to 100,000."));
            }
            payload["quantity"] = json!(qty);
            let po = order_stock(tx, store, d.subject_id.unwrap_or_default(), qty, Some(d.id)).await?;
            amount = qty as i64 * po.unit_cost_cents;
            (json!({ "purchase_order_id": po.id }), format!("Ordered {qty} from {} as PO-{}", po.supplier, po.number))
        }
        "price" => {
            let p = product(tx, store, d.subject_id).await?;
            let to = edits.price_cents.unwrap_or(int(&payload, "to_cents"));
            if to <= 0 || to > 100_000_000 {
                return Err(error::field("price_cents", "Enter a price above zero."));
            }
            payload["to_cents"] = json!(to);
            let (from, name) = (p.price_cents, p.name.clone());
            let mut p = p.into_active_model();
            p.price_cents = Set(to);
            p.update(tx).await?;
            (json!({ "from_cents": from, "to_cents": to }), format!("Changed {name} from {} to {}", usd(from), usd(to)))
        }
        "refund" => {
            let cents = edits.amount_cents.unwrap_or(int(&payload, "amount_cents"));
            payload["amount_cents"] = json!(cents);
            amount = cents;
            let mut r = request(tx, store, d.subject_id).await?.into_active_model();
            let order = order_service::find(tx, store, *r.order_id.as_ref()).await?;
            let before = order.status.clone();
            let order = order_service::refund(tx, order, cents).await?;
            r.status = Set("approved".into());
            r.update(tx).await?;
            (json!({ "order_id": order.id, "cents": cents, "status": before }), format!("Refunded {} on order {}", usd(cents), payload["order_number"].as_str().unwrap_or("")))
        }
        "hold" => {
            let o = order_service::find(tx, store, d.subject_id.unwrap_or_default()).await?;
            if o.status != "paid" {
                return Err(error::conflict(format!("This order is already {}, so it can't be held.", o.status)));
            }
            let mut o = o.into_active_model();
            o.status = Set("held".into());
            let o = o.update(tx).await?;
            (json!({ "order_id": o.id }), format!("Held order {}", payload["order_number"].as_str().unwrap_or("")))
        }
        "size_guide" => {
            let ids: Vec<Uuid> = serde_json::from_value(payload["product_ids"].clone()).unwrap_or_default();
            set_size_guide(tx, store, &ids, true).await?;
            (json!({ "product_ids": ids }), format!("Added the size guide to {} products", ids.len()))
        }
        "describe" => {
            let p = product(tx, store, d.subject_id).await?;
            let text = edits.description.unwrap_or_else(|| payload["description"].as_str().unwrap_or("").into());
            if text.trim().is_empty() {
                return Err(error::field("description", "Write a description first."));
            }
            payload["description"] = json!(text);
            let (old, name) = (p.description.clone(), p.name.clone());
            let mut p = p.into_active_model();
            p.description = Set(text.clone());
            p.update(tx).await?;
            (json!({ "description": old, "new": text }), format!("Wrote a description for {name}"))
        }
        other => return Err(error::bad(format!("Unknown slip type {other}."))),
    };
    let mut d = d.into_active_model();
    d.payload = Set(payload);
    d.amount_cents = Set(amount);
    d.undo = Set(Some(undo));
    d.status = Set(if actor.kind == "agent" { "auto_approved" } else { "approved" }.into());
    d.decided_by = Set(Some(if actor.kind == "agent" { "Guardrails".into() } else { actor.name.clone() }));
    d.decided_at = Set(Some(Utc::now()));
    let d = d.update(tx).await?;
    log::write(tx, store, actor, if actor.kind == "agent" { "acted" } else { "signed" }, note, link, Some(d.id)).await?;
    Ok(d)
}

pub async fn reject(tx: &DatabaseTransaction, store: Uuid, id: Uuid, actor: &Actor, reason: &str) -> Result<decisions::Model> {
    let d = find(tx, store, id).await?;
    waiting(&d)?;
    let reason = reason.trim();
    if reason.is_empty() {
        return Err(error::field("reason", "Say why, so the agent and your team can learn from it."));
    }
    if d.kind == "refund" {
        let mut r = request(tx, store, d.subject_id).await?.into_active_model();
        r.status = Set("declined".into());
        r.update(tx).await?;
    }
    let (title, link) = (d.title.clone(), link(&d));
    let mut d = d.into_active_model();
    d.status = Set("rejected".into());
    d.reject_reason = Set(Some(reason.into()));
    d.decided_by = Set(Some(actor.name.clone()));
    d.decided_at = Set(Some(Utc::now()));
    let d = d.update(tx).await?;
    log::write(tx, store, actor, "sent back", format!("{title}. {reason}"), link, Some(d.id)).await?;
    Ok(d)
}

/// Takes a signature back. Refuses when the world has moved on since.
pub async fn undo(tx: &DatabaseTransaction, store: Uuid, id: Uuid, actor: &Actor) -> Result<decisions::Model> {
    let d = find(tx, store, id).await?;
    if !matches!(d.status.as_str(), "approved" | "auto_approved" | "rejected") {
        return Err(error::conflict("There is nothing to undo on this slip."));
    }
    if d.decided_at.is_none_or(|t| Utc::now() - t > Duration::hours(UNDO_HOURS)) {
        return Err(error::conflict(format!("Slips can be undone for {UNDO_HOURS} hours. This one is older.")));
    }
    let u = d.undo.clone().unwrap_or(Value::Null);
    let id_of = |key: &str| u[key].as_str().and_then(|s| Uuid::parse_str(s).ok()).unwrap_or_default();
    match d.kind.as_str() {
        "refund" if d.status == "rejected" => reopen_request(tx, store, d.subject_id).await?,
        _ if d.status == "rejected" => {}
        "reorder" => {
            cancel_stock(tx, store, id_of("purchase_order_id")).await?;
        }
        "price" => {
            let p = product(tx, store, d.subject_id).await?;
            if p.price_cents != int(&u, "to_cents") {
                return Err(error::conflict("The price has changed since. Set it on the product page instead."));
            }
            let mut p = p.into_active_model();
            p.price_cents = Set(int(&u, "from_cents"));
            p.update(tx).await?;
        }
        "refund" => {
            let o = order_service::find(tx, store, id_of("order_id")).await?;
            let cents = int(&u, "cents");
            if o.refunded_cents < cents {
                return Err(error::conflict("The refund on this order has changed since."));
            }
            let mut o = o.into_active_model();
            o.refunded_cents = Set(o.refunded_cents.unwrap() - cents);
            o.status = Set(u["status"].as_str().unwrap_or("shipped").into());
            o.update(tx).await?;
            reopen_request(tx, store, d.subject_id).await?;
        }
        "hold" => {
            let o = order_service::find(tx, store, id_of("order_id")).await?;
            if o.status != "held" {
                return Err(error::conflict(format!("This order is already {}.", o.status)));
            }
            let mut o = o.into_active_model();
            o.status = Set("paid".into());
            o.update(tx).await?;
        }
        "size_guide" => {
            let ids: Vec<Uuid> = serde_json::from_value(u["product_ids"].clone()).unwrap_or_default();
            set_size_guide(tx, store, &ids, false).await?;
        }
        "describe" => {
            let p = product(tx, store, d.subject_id).await?;
            if Some(p.description.as_str()) != u["new"].as_str() {
                return Err(error::conflict("The description has changed since. Edit it on the product page instead."));
            }
            let mut p = p.into_active_model();
            p.description = Set(u["description"].as_str().unwrap_or("").into());
            p.update(tx).await?;
        }
        _ => {}
    }
    // Back on the pile, unless the agent has already asked again.
    let again = decisions::Entity::find()
        .filter(decisions::Column::StoreId.eq(store))
        .filter(decisions::Column::Kind.eq(&d.kind))
        .filter(decisions::Column::SubjectId.eq(d.subject_id))
        .filter(decisions::Column::Status.eq("waiting"))
        .count(tx)
        .await?;
    let (title, link) = (d.title.clone(), link(&d));
    let mut d = d.into_active_model();
    d.status = Set(if again == 0 { "waiting" } else { "undone" }.into());
    d.undo = Set(None);
    d.reject_reason = Set(None);
    d.decided_by = Set(None);
    d.decided_at = Set(None);
    let d = d.update(tx).await?;
    log::write(tx, store, actor, "undid", title, link, Some(d.id)).await?;
    Ok(d)
}

fn link(d: &decisions::Model) -> Option<String> {
    let id = d.subject_id;
    match d.kind.as_str() {
        "reorder" | "price" | "describe" => id.map(|i| format!("/app/products/{i}")),
        "hold" => id.map(|i| format!("/app/orders/{i}")),
        "refund" => d.payload["order_id"].as_str().map(|i| format!("/app/orders/{i}")),
        _ => Some("/app/products".into()),
    }
}

async fn product(db: &impl ConnectionTrait, store: Uuid, id: Option<Uuid>) -> Result<products::Model> {
    products::Entity::find_by_id(id.unwrap_or_default())
        .filter(products::Column::StoreId.eq(store))
        .lock_exclusive()
        .one(db)
        .await?
        .ok_or_else(|| error::missing("product"))
}

async fn request(db: &impl ConnectionTrait, store: Uuid, id: Option<Uuid>) -> Result<refund_requests::Model> {
    refund_requests::Entity::find_by_id(id.unwrap_or_default())
        .filter(refund_requests::Column::StoreId.eq(store))
        .one(db)
        .await?
        .ok_or_else(|| error::missing("refund request"))
}

async fn reopen_request(db: &impl ConnectionTrait, store: Uuid, id: Option<Uuid>) -> Result<()> {
    let mut r = request(db, store, id).await?.into_active_model();
    r.status = Set("open".into());
    r.update(db).await?;
    Ok(())
}

async fn set_size_guide(db: &impl ConnectionTrait, store: Uuid, ids: &[Uuid], on: bool) -> Result<(), DbErr> {
    products::Entity::update_many()
        .col_expr(products::Column::HasSizeGuide, Expr::value(on))
        .filter(products::Column::StoreId.eq(store))
        .filter(products::Column::Id.is_in(ids.iter().copied()))
        .exec(db)
        .await?;
    Ok(())
}

/// Orders units from a product's supplier and counts them as on the way.
pub async fn order_stock(db: &impl ConnectionTrait, store: Uuid, product_id: Uuid, qty: i32, decision: Option<Uuid>) -> Result<purchase_orders::Model> {
    let p = product(db, store, Some(product_id)).await?;
    let last = purchase_orders::Entity::find()
        .filter(purchase_orders::Column::StoreId.eq(store))
        .order_by_desc(purchase_orders::Column::Number)
        .one(db)
        .await?
        .map_or(400, |o| o.number);
    let now = Utc::now();
    let po = purchase_orders::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(store),
        number: Set(last + 1),
        product_id: Set(p.id),
        supplier: Set(p.supplier.clone()),
        qty: Set(qty),
        unit_cost_cents: Set(p.cost_cents),
        status: Set("sent".into()),
        decision_id: Set(decision),
        expected_at: Set(now + Duration::days(p.lead_days as i64)),
        created_at: Set(now),
    }
    .insert(db)
    .await?;
    let inbound = p.inbound + qty;
    let mut p = p.into_active_model();
    p.inbound = Set(inbound);
    p.update(db).await?;
    Ok(po)
}

async fn sent(db: &impl ConnectionTrait, store: Uuid, id: Uuid) -> Result<purchase_orders::Model> {
    let po = purchase_orders::Entity::find_by_id(id)
        .filter(purchase_orders::Column::StoreId.eq(store))
        .lock_exclusive()
        .one(db)
        .await?
        .ok_or_else(|| error::missing("purchase order"))?;
    if po.status != "sent" {
        return Err(error::conflict(format!("PO-{} is already {}.", po.number, po.status)));
    }
    Ok(po)
}

pub async fn cancel_stock(db: &impl ConnectionTrait, store: Uuid, id: Uuid) -> Result<purchase_orders::Model> {
    close_stock(db, store, id, "cancelled").await
}

/// The delivery arrived: move the units from "on the way" to the shelf.
pub async fn receive_stock(db: &impl ConnectionTrait, store: Uuid, id: Uuid) -> Result<purchase_orders::Model> {
    close_stock(db, store, id, "received").await
}

async fn close_stock(db: &impl ConnectionTrait, store: Uuid, id: Uuid, status: &str) -> Result<purchase_orders::Model> {
    let po = sent(db, store, id).await?;
    let p = product(db, store, Some(po.product_id)).await?;
    let (inbound, on_hand) = (Ord::max(p.inbound - po.qty, 0), p.on_hand + if status == "received" { po.qty } else { 0 });
    let mut p = p.into_active_model();
    p.inbound = Set(inbound);
    p.on_hand = Set(on_hand);
    p.update(db).await?;
    let mut po = po.into_active_model();
    po.status = Set(status.into());
    Ok(po.update(db).await?)
}
