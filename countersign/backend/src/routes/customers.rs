use crate::auth::Ctx;
use crate::core::roles::Role;
use crate::db::{row, rows};
use crate::entities::{customers, messages, segments};
use crate::error::{self, Api, Body, Query, Result};
use crate::services::log::{self, Actor};
use crate::state::App;
use axum::extract::Path;
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use chrono::Utc;
use sea_orm::prelude::DateTimeUtc;
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/customers", get(list))
        .route("/customers/{id}", get(one).patch(update))
        .route("/customers/{id}/message", post(message))
        .route("/segments", get(segment_list).post(segment_create))
        .route("/segments/{id}", delete(segment_delete))
        .route("/segments/{id}/message", post(segment_message))
}

#[derive(FromQueryResult, Serialize)]
struct Row {
    id: Uuid,
    name: String,
    email: String,
    city: String,
    marketing_ok: bool,
    orders: i64,
    spent_cents: i64,
    refunds: i64,
    last_order_at: Option<DateTimeUtc>,
}

/// One row for each customer of store $1, with totals.
const PEOPLE: &str = "SELECT c.id, c.name, c.email, c.city, c.marketing_ok, count(o.id) AS orders, coalesce(sum(o.total_cents - o.refunded_cents), 0)::bigint AS spent_cents,
        count(o.id) FILTER (WHERE o.refunded_cents > 0) AS refunds, max(o.placed_at) AS last_order_at
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled' WHERE c.store_id = $1 GROUP BY c.id";

#[derive(Deserialize)]
struct Filter {
    #[serde(default)]
    q: String,
    segment: Option<Uuid>,
    #[serde(default)]
    page: u32,
}
const PAGE: u32 = 25;

struct Rule {
    orders: i32,
    spend: i64,
    quiet: i32,
}

async fn rule(ctx: &Ctx, id: Uuid) -> Result<(segments::Model, Rule)> {
    let s = segments::Entity::find_by_id(id).filter(segments::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("segment"))?;
    let r = Rule { orders: s.min_orders, spend: s.min_spend_cents, quiet: s.quiet_days };
    Ok((s, r))
}

const MATCHES: &str = "orders >= $2 AND spent_cents >= $3 AND ($4 = 0 OR last_order_at < now() - $4 * interval '1 day')";

async fn list(ctx: Ctx, Query(f): Query<Filter>) -> Api<Value> {
    #[derive(FromQueryResult, Serialize)]
    struct Totals {
        n: i64,
        spent: i64,
        back: i64,
        bought: i64,
        quiet: i64,
    }
    let r = match f.segment {
        Some(id) => rule(&ctx, id).await?.1,
        None => Rule { orders: 0, spend: 0, quiet: 0 },
    };
    let q = f.q.trim().replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_");
    let v: Vec<sea_orm::Value> = vec![ctx.store.id.into(), r.orders.into(), r.spend.into(), r.quiet.into(), q.into()];
    let filter = format!("{MATCHES} AND ($5 = '' OR name ILIKE '%' || $5 || '%' OR email ILIKE '%' || $5 || '%' OR city ILIKE '%' || $5 || '%')");
    let offset = Ord::min(f.page, 100_000) * PAGE;
    let people: Vec<Row> = rows(&ctx.db, &format!("SELECT * FROM ({PEOPLE}) p WHERE {filter} ORDER BY spent_cents DESC, name LIMIT {PAGE} OFFSET {offset}"), v.clone()).await?;
    let t: Option<Totals> = row(
        &ctx.db,
        &format!("SELECT count(*) AS n, coalesce(sum(spent_cents), 0)::bigint AS spent, count(*) FILTER (WHERE orders > 1) AS back, count(*) FILTER (WHERE orders > 0) AS bought, count(*) FILTER (WHERE last_order_at < now() - interval '30 days') AS quiet FROM ({PEOPLE}) p WHERE {filter}"),
        v,
    )
    .await?;
    let pages = t.as_ref().map_or(0, |t| (t.n as u32).div_ceil(PAGE));
    Ok(Json(json!({ "customers": people, "totals": t, "page": f.page, "pages": pages })))
}

async fn find(ctx: &Ctx, id: Uuid) -> Result<customers::Model> {
    customers::Entity::find_by_id(id).filter(customers::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("customer"))
}

async fn one(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    #[derive(FromQueryResult, Serialize)]
    struct Order {
        id: Uuid,
        number: i32,
        status: String,
        total_cents: i64,
        refunded_cents: i64,
        placed_at: DateTimeUtc,
        channel_name: String,
        channel: String,
    }
    #[derive(FromQueryResult, Serialize)]
    struct Liked {
        id: Uuid,
        name: String,
        art: String,
        tint: String,
        units: i64,
    }
    let c = find(&ctx, id).await?;
    let totals: Option<Row> = row(&ctx.db, &format!("SELECT * FROM ({PEOPLE}) p WHERE id = $2"), vec![ctx.store.id.into(), id.into()]).await?;
    let orders: Vec<Order> = rows(
        &ctx.db,
        "SELECT o.id, o.number, o.status, o.total_cents, o.refunded_cents, o.placed_at, ch.name AS channel_name, ch.kind AS channel FROM orders o JOIN channels ch ON ch.id = o.channel_id WHERE o.customer_id = $1 ORDER BY o.placed_at DESC LIMIT 50",
        vec![id.into()],
    )
    .await?;
    let liked: Vec<Liked> = rows(
        &ctx.db,
        "SELECT p.id, p.name, p.art, p.tint, sum(i.qty)::bigint AS units FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id WHERE o.customer_id = $1 AND o.status <> 'cancelled' GROUP BY p.id ORDER BY units DESC, p.name LIMIT 5",
        vec![id.into()],
    )
    .await?;
    let messages = messages::Entity::find().filter(messages::Column::CustomerId.eq(id)).order_by_desc(messages::Column::CreatedAt).limit(20).all(&ctx.db).await?;
    Ok(Json(json!({ "customer": c, "totals": totals, "orders": orders, "liked": liked, "messages": messages })))
}

#[derive(Deserialize)]
struct Patch {
    note: String,
}

async fn update(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<Patch>) -> Api<customers::Model> {
    ctx.need(Role::Approver)?;
    if b.note.chars().count() > 2000 {
        return Err(error::field("note", "Use up to 2,000 characters."));
    }
    let mut c = find(&ctx, id).await?.into_active_model();
    c.note = Set(b.note.trim().into());
    Ok(Json(c.update(&ctx.db).await?))
}

#[derive(Deserialize)]
struct Message {
    subject: String,
    body: String,
}

fn check(m: &Message) -> Result<()> {
    if m.subject.trim().is_empty() || m.subject.chars().count() > 150 {
        return Err(error::field("subject", "Write a subject of up to 150 characters."));
    }
    if m.body.trim().is_empty() || m.body.chars().count() > 5000 {
        return Err(error::field("body", "Write a message of up to 5,000 characters."));
    }
    Ok(())
}

fn draft(ctx: &Ctx, m: &Message, to: Uuid, name: &str, segment: Option<Uuid>) -> messages::ActiveModel {
    let first = name.split(' ').next().unwrap_or(name);
    messages::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(ctx.store.id),
        customer_id: Set(to),
        segment_id: Set(segment),
        subject: Set(m.subject.trim().replace("{first_name}", first)),
        body: Set(m.body.trim().replace("{first_name}", first)),
        sent_by: Set(ctx.name.clone()),
        created_at: Set(Utc::now()),
    }
}

async fn message(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<Message>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    check(&b)?;
    let c = find(&ctx, id).await?;
    draft(&ctx, &b, c.id, &c.name, None).insert(&ctx.db).await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "wrote", format!("A message to {}", c.name), Some(format!("/app/customers/{id}")), None).await?;
    Ok(Json(json!({ "saved": 1 })))
}

async fn segment_list(ctx: Ctx) -> Api<Vec<Value>> {
    let all = segments::Entity::find().filter(segments::Column::StoreId.eq(ctx.store.id)).order_by_asc(segments::Column::CreatedAt).order_by_asc(segments::Column::Name).all(&ctx.db).await?;
    let mut out = Vec::new();
    for s in all {
        #[derive(FromQueryResult)]
        struct N {
            n: i64,
            mail: i64,
        }
        let v: Vec<sea_orm::Value> = vec![ctx.store.id.into(), s.min_orders.into(), s.min_spend_cents.into(), s.quiet_days.into()];
        let n: Option<N> = row(&ctx.db, &format!("SELECT count(*) AS n, count(*) FILTER (WHERE marketing_ok) AS mail FROM ({PEOPLE}) p WHERE {MATCHES}"), v).await?;
        let n = n.unwrap_or(N { n: 0, mail: 0 });
        out.push(json!({ "id": s.id, "name": s.name, "min_orders": s.min_orders, "min_spend_cents": s.min_spend_cents, "quiet_days": s.quiet_days, "people": n.n, "can_mail": n.mail }));
    }
    Ok(Json(out))
}

#[derive(Deserialize)]
struct NewSegment {
    name: String,
    min_orders: i32,
    min_spend_cents: i64,
    quiet_days: i32,
}

async fn segment_create(ctx: Ctx, Body(b): Body<NewSegment>) -> Api<segments::Model> {
    ctx.need(Role::Approver)?;
    let name = b.name.trim();
    if name.is_empty() || name.chars().count() > 60 {
        return Err(error::field("name", "Enter a name of up to 60 characters."));
    }
    if b.min_orders < 0 || b.min_spend_cents < 0 || b.quiet_days < 0 {
        return Err(error::bad("Numbers can't be below zero."));
    }
    if b.min_orders == 0 && b.min_spend_cents == 0 && b.quiet_days == 0 {
        return Err(error::bad("Set at least one rule, or the group would hold everyone."));
    }
    let s = segments::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(ctx.store.id),
        name: Set(name.into()),
        min_orders: Set(b.min_orders),
        min_spend_cents: Set(b.min_spend_cents),
        quiet_days: Set(b.quiet_days),
        created_at: Set(Utc::now()),
    }
    .insert(&ctx.db)
    .await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "added", format!("Customer group {}", s.name), Some("/app/customers".into()), None).await?;
    Ok(Json(s))
}

async fn segment_delete(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    let (s, _) = rule(&ctx, id).await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "removed", format!("Customer group {}", s.name), None, None).await?;
    s.delete(&ctx.db).await?;
    Ok(Json(json!({ "ok": true })))
}

/// Writes one message for each person in a group who agreed to get email.
async fn segment_message(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<Message>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    check(&b)?;
    let (s, r) = rule(&ctx, id).await?;
    let v: Vec<sea_orm::Value> = vec![ctx.store.id.into(), r.orders.into(), r.spend.into(), r.quiet.into()];
    let people: Vec<Row> = rows(&ctx.db, &format!("SELECT * FROM ({PEOPLE}) p WHERE {MATCHES} AND marketing_ok"), v).await?;
    if people.is_empty() {
        return Err(error::conflict("Nobody in this group agreed to get email."));
    }
    let tx = ctx.db.begin().await?;
    for chunk in people.chunks(1000) {
        messages::Entity::insert_many(chunk.iter().map(|p| draft(&ctx, &b, p.id, &p.name, Some(id)))).exec_without_returning(&tx).await?;
    }
    log::write(&tx, ctx.store.id, &Actor::from(&ctx), "wrote", format!("\u{201c}{}\u{201d} to {} people in {}", b.subject.trim(), people.len(), s.name), Some("/app/customers".into()), None).await?;
    tx.commit().await?;
    Ok(Json(json!({ "saved": people.len() })))
}
