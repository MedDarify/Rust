//! People, invites, API keys and the work log.
use crate::auth::Ctx;
use crate::core::{roles::{self, Role}, secrets};
use crate::db::rows;
use crate::entities::{activities, api_keys, invites, members, sessions, users};
use crate::error::{self, Api, Body, Query, Result};
use crate::services::log::{self, Actor};
use crate::state::App;
use axum::extract::Path;
use axum::routing::{delete, get, patch};
use axum::{Json, Router};
use chrono::{Duration, Utc};
use sea_orm::prelude::DateTimeUtc;
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/team", get(list).post(invite))
        .route("/team/{id}", patch(change_role).delete(remove))
        .route("/invites/{id}", delete(take_back))
        .route("/keys", get(keys).post(new_key))
        .route("/keys/{id}", delete(revoke))
        .route("/log", get(work_log))
}

#[derive(FromQueryResult, Serialize)]
struct Person {
    id: Uuid,
    user_id: Uuid,
    name: String,
    email: String,
    role: String,
    created_at: DateTimeUtc,
}

async fn list(ctx: Ctx) -> Api<Value> {
    let people: Vec<Person> = rows(
        &ctx.db,
        "SELECT m.id, m.user_id, u.name, u.email, m.role, m.created_at FROM members m JOIN users u ON u.id = m.user_id WHERE m.store_id = $1 ORDER BY m.created_at, u.name",
        vec![ctx.store.id.into()],
    )
    .await?;
    let open = invites::Entity::find().filter(invites::Column::StoreId.eq(ctx.store.id)).filter(invites::Column::ExpiresAt.gt(Utc::now())).order_by_desc(invites::Column::CreatedAt).all(&ctx.db).await?;
    Ok(Json(json!({ "people": people, "invites": open, "seats": roles::seats(&ctx.store.plan) })))
}

#[derive(Deserialize)]
struct Invite {
    email: String,
    role: String,
}

fn check_role(ctx: &Ctx, role: &str) -> Result<Role> {
    let r = Role::parse(role).ok_or_else(|| error::field("role", "Pick a role."))?;
    // Nobody can hand out more than they have.
    if r > ctx.role { Err(error::forbidden()) } else { Ok(r) }
}

async fn invite(ctx: Ctx, Body(b): Body<Invite>) -> Api<Value> {
    ctx.need(Role::Admin)?;
    check_role(&ctx, &b.role)?;
    let email = b.email.trim().to_lowercase();
    if !email.contains('@') || email.len() > 200 {
        return Err(error::field("email", "Enter an email like name@example.com."));
    }
    let sid = ctx.store.id;
    let inside = crate::db::number(&ctx.db, "SELECT count(*) AS n FROM members m JOIN users u ON u.id = m.user_id WHERE m.store_id = $1 AND u.email = $2", vec![sid.into(), email.clone().into()]).await?;
    if inside > 0 {
        return Err(error::field("email", "This person is already in the team."));
    }
    // A new invite replaces the old one for the same email.
    invites::Entity::delete_many().filter(invites::Column::StoreId.eq(sid)).filter(invites::Column::Email.eq(&email)).exec(&ctx.db).await?;
    let used = members::Entity::find().filter(members::Column::StoreId.eq(sid)).count(&ctx.db).await? + invites::Entity::find().filter(invites::Column::StoreId.eq(sid)).filter(invites::Column::ExpiresAt.gt(Utc::now())).count(&ctx.db).await?;
    if used >= roles::seats(&ctx.store.plan) {
        return Err(error::conflict(format!("Your plan has {} seats and all are taken. Change the plan or remove someone.", roles::seats(&ctx.store.plan))));
    }
    let (token, token_hash) = secrets::token();
    let now = Utc::now();
    let i = invites::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(sid),
        email: Set(email.clone()),
        role: Set(b.role.clone()),
        token_hash: Set(token_hash),
        invited_by: Set(ctx.name.clone()),
        expires_at: Set(now + Duration::days(7)),
        created_at: Set(now),
    }
    .insert(&ctx.db)
    .await?;
    log::write(&ctx.db, sid, &Actor::from(&ctx), "invited", format!("{email} as {}", b.role), Some("/app/settings/team".into()), None).await?;
    // Shown once. Only its hash is kept.
    Ok(Json(json!({ "id": i.id, "path": format!("/invite/{token}") })))
}

async fn take_back(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    ctx.need(Role::Admin)?;
    let i = invites::Entity::find_by_id(id).filter(invites::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("invite"))?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "removed", format!("Invite for {}", i.email), Some("/app/settings/team".into()), None).await?;
    i.delete(&ctx.db).await?;
    Ok(Json(json!({ "ok": true })))
}

/// Finds a member that the caller may change, and keeps the store from losing its last owner.
async fn target(tx: &DatabaseTransaction, ctx: &Ctx, id: Uuid) -> Result<(members::Model, users::Model)> {
    ctx.need(Role::Admin)?;
    // Locks the whole team, so two owners can't remove each other at the same moment.
    let team = members::Entity::find().filter(members::Column::StoreId.eq(ctx.store.id)).lock_exclusive().all(tx).await?;
    let m = team.iter().find(|m| m.id == id).cloned().ok_or_else(|| error::missing("person"))?;
    if m.role == "owner" {
        ctx.need(Role::Owner)?;
        if team.iter().filter(|m| m.role == "owner").count() == 1 {
            return Err(error::conflict("A store needs at least one owner. Make someone else an owner first."));
        }
    }
    let u = users::Entity::find_by_id(m.user_id).one(tx).await?.ok_or_else(|| error::missing("person"))?;
    Ok((m, u))
}

#[derive(Deserialize)]
struct NewRole {
    role: String,
}

async fn change_role(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<NewRole>) -> Api<Value> {
    check_role(&ctx, &b.role)?;
    let tx = ctx.db.begin().await?;
    let (m, u) = target(&tx, &ctx, id).await?;
    let mut m = m.into_active_model();
    m.role = Set(b.role.clone());
    m.update(&tx).await?;
    log::write(&tx, ctx.store.id, &Actor::from(&ctx), "changed", format!("{} is now {}", u.name, b.role), Some("/app/settings/team".into()), None).await?;
    tx.commit().await?;
    Ok(Json(json!({ "ok": true })))
}

async fn remove(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    let tx = ctx.db.begin().await?;
    let (m, u) = target(&tx, &ctx, id).await?;
    sessions::Entity::delete_many().filter(sessions::Column::StoreId.eq(ctx.store.id)).filter(sessions::Column::UserId.eq(m.user_id)).exec(&tx).await?;
    m.delete(&tx).await?;
    log::write(&tx, ctx.store.id, &Actor::from(&ctx), "removed", format!("{} from the team", u.name), Some("/app/settings/team".into()), None).await?;
    tx.commit().await?;
    Ok(Json(json!({ "ok": true })))
}

async fn keys(ctx: Ctx) -> Api<Vec<api_keys::Model>> {
    ctx.need(Role::Admin)?;
    Ok(Json(api_keys::Entity::find().filter(api_keys::Column::StoreId.eq(ctx.store.id)).filter(api_keys::Column::RevokedAt.is_null()).order_by_desc(api_keys::Column::CreatedAt).all(&ctx.db).await?))
}

#[derive(Deserialize)]
struct NewKey {
    name: String,
}

async fn new_key(ctx: Ctx, Body(b): Body<NewKey>) -> Api<Value> {
    ctx.need(Role::Admin)?;
    let name = b.name.trim();
    if name.is_empty() || name.chars().count() > 60 {
        return Err(error::field("name", "Say what the key is for, in up to 60 characters."));
    }
    let key = format!("cs_{}", secrets::token().0);
    let k = api_keys::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(ctx.store.id),
        name: Set(name.into()),
        prefix: Set(key[..9].into()),
        key_hash: Set(secrets::hash_token(&key)),
        last_used_at: Set(None),
        revoked_at: Set(None),
        created_at: Set(Utc::now()),
    }
    .insert(&ctx.db)
    .await?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "created", format!("API key {}", k.name), Some("/app/settings/api".into()), None).await?;
    Ok(Json(json!({ "key": key, "id": k.id })))
}

async fn revoke(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    ctx.need(Role::Admin)?;
    let k = api_keys::Entity::find_by_id(id).filter(api_keys::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("key"))?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "revoked", format!("API key {}", k.name), Some("/app/settings/api".into()), None).await?;
    let mut k = k.into_active_model();
    k.revoked_at = Set(Some(Utc::now()));
    k.update(&ctx.db).await?;
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
struct Filter {
    /// person, agent or empty for both
    #[serde(default)]
    who: String,
    /// Hides the "checked" lines agents write all day.
    #[serde(default)]
    changes: bool,
    #[serde(default)]
    page: u64,
}

async fn work_log(ctx: Ctx, Query(f): Query<Filter>) -> Api<Value> {
    let mut find = activities::Entity::find().filter(activities::Column::StoreId.eq(ctx.store.id));
    if !f.who.is_empty() {
        find = find.filter(activities::Column::ActorKind.eq(&f.who));
    }
    if f.changes {
        find = find.filter(activities::Column::Action.ne("checked"));
    }
    let pages = find.order_by_desc(activities::Column::CreatedAt).paginate(&ctx.db, 30);
    let total = pages.num_items_and_pages().await?;
    Ok(Json(json!({ "lines": pages.fetch_page(f.page).await?, "page": f.page, "pages": total.number_of_pages, "total": total.number_of_items })))
}
