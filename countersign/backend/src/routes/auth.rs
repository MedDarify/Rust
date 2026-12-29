//! Sign up, sign in, your own account, and your stores.
use crate::auth::{self, Ctx};
use crate::core::{roles::Role, secrets};
use crate::entities::{agents, channels, invites, members, products, sessions, stores, users};
use crate::error::{self, Api, Body, Result};
use crate::services::log::{self, Actor};
use crate::services::{agents as runner, seed, stores as store_service};
use crate::state::App;
use axum::extract::{Path, State};
use axum::http::header::SET_COOKIE;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use chrono::Utc;
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/auth/signup", post(signup))
        .route("/auth/login", post(login))
        .route("/auth/logout", post(logout))
        .route("/auth/me", get(me).patch(update_me))
        .route("/auth/password", post(change_password))
        .route("/auth/invite/{token}", get(invite).post(accept_invite))
        .route("/stores", post(open_store))
        .route("/stores/{id}/switch", post(switch))
        .route("/store", patch(update_store))
        .route("/store/setup", post(setup))
}

fn check_email(raw: &str) -> Result<String> {
    let e = raw.trim().to_lowercase();
    let good = e.len() <= 200 && !e.contains(char::is_whitespace) && e.split_once('@').is_some_and(|(a, b)| !a.is_empty() && b.contains('.') && !b.starts_with('.') && !b.ends_with('.'));
    if good { Ok(e) } else { Err(error::field("email", "Enter an email like name@example.com.")) }
}

fn check_name(raw: &str, field: &'static str) -> Result<String> {
    let n = raw.trim();
    if n.is_empty() || n.chars().count() > 80 { Err(error::field(field, "Enter a name of up to 80 characters.")) } else { Ok(n.into()) }
}

fn check_new_password(p: &str) -> Result<()> {
    if (8..=200).contains(&p.len()) { Ok(()) } else { Err(error::field("password", "Use at least 8 characters.")) }
}

async fn hash(password: String) -> String {
    tokio::task::spawn_blocking(move || secrets::hash_password(&password)).await.expect("hashing does not panic")
}

async fn matches(password: String, hash: String) -> bool {
    tokio::task::spawn_blocking(move || secrets::check_password(&password, &hash)).await.unwrap_or(false)
}

fn signed_in(app: &App, token: &str) -> Response {
    ([(SET_COOKIE, auth::cookie(app, token))], Json(json!({ "ok": true }))).into_response()
}

async fn new_user(db: &impl ConnectionTrait, email: String, name: String, password: String) -> Result<users::Model> {
    let user = users::ActiveModel { id: Set(Uuid::new_v4()), email: Set(email), name: Set(name), password_hash: Set(hash(password).await), created_at: Set(Utc::now()) };
    user.insert(db).await.map_err(|e| match e.sql_err() {
        Some(SqlErr::UniqueConstraintViolation(_)) => error::field("email", "This email already has an account. Sign in instead."),
        _ => e.into(),
    })
}

#[derive(Deserialize)]
struct Signup {
    name: String,
    email: String,
    password: String,
    store: String,
}

async fn signup(State(app): State<App>, Body(b): Body<Signup>) -> Result<Response> {
    let (name, email, store) = (check_name(&b.name, "name")?, check_email(&b.email)?, check_name(&b.store, "store")?);
    check_new_password(&b.password)?;
    let tx = app.db.begin().await?;
    let user = new_user(&tx, email, name, b.password).await?;
    let store = store_service::open(&tx, &store, user.id).await?;
    let token = auth::start_session(&tx, user.id, store.id).await?;
    tx.commit().await?;
    Ok(signed_in(&app, &token))
}

#[derive(Deserialize)]
struct Login {
    email: String,
    password: String,
}

/// A hash nobody has the password of, so an unknown email takes as long as a known one.
const NOBODY: &str = "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$RdescudvJCsgt3ub+b7dWRWJTmaaJObG1hN0ZmYkF6U";

async fn login(State(app): State<App>, Body(b): Body<Login>) -> Result<Response> {
    let email = b.email.trim().to_lowercase();
    app.count_try(&email)?;
    let user = users::Entity::find().filter(users::Column::Email.eq(&email)).one(&app.db).await?;
    let known = user.as_ref().map_or(NOBODY.to_string(), |u| u.password_hash.clone());
    let good = matches(b.password, known).await;
    let Some(user) = user.filter(|_| good) else {
        return Err(error::field("password", "The email or password is wrong."));
    };
    app.clear_tries(&email);
    let member = members::Entity::find()
        .filter(members::Column::UserId.eq(user.id))
        .order_by_asc(members::Column::CreatedAt)
        .one(&app.db)
        .await?
        .ok_or_else(|| error::field("email", "This account is not in any store. Ask for a new invite."))?;
    sessions::Entity::delete_many().filter(sessions::Column::ExpiresAt.lt(Utc::now())).exec(&app.db).await?;
    let token = auth::start_session(&app.db, user.id, member.store_id).await?;
    Ok(signed_in(&app, &token))
}

async fn logout(ctx: Ctx) -> Result<Response> {
    if let Some(id) = ctx.session {
        sessions::Entity::delete_by_id(id).exec(&ctx.db).await?;
    }
    Ok(([(SET_COOKIE, auth::no_cookie())], Json(json!({ "ok": true }))).into_response())
}

#[derive(FromQueryResult, Serialize)]
struct StoreRow {
    id: Uuid,
    name: String,
    role: String,
}

async fn me(ctx: Ctx) -> Api<Value> {
    let user = ctx.person()?;
    let stores: Vec<StoreRow> = crate::db::rows(
        &ctx.db,
        "SELECT s.id, s.name, m.role FROM members m JOIN stores s ON s.id = m.store_id WHERE m.user_id = $1 ORDER BY m.created_at",
        vec![user.id.into()],
    )
    .await?;
    let channels = channels::Entity::find().filter(channels::Column::StoreId.eq(ctx.store.id)).count(&ctx.db).await?;
    Ok(Json(json!({ "user": user, "role": ctx.role, "store": ctx.store, "stores": stores, "prefs": ctx.member.as_ref().map(|m| &m.prefs), "channels": channels })))
}

#[derive(Deserialize)]
struct Me {
    name: Option<String>,
    prefs: Option<Prefs>,
}
#[derive(Deserialize, Serialize)]
struct Prefs {
    slips: bool,
    alerts: bool,
}

async fn update_me(ctx: Ctx, Body(b): Body<Me>) -> Api<Value> {
    let user = ctx.person()?.clone();
    if let Some(name) = b.name {
        let mut u = user.into_active_model();
        u.name = Set(check_name(&name, "name")?);
        u.update(&ctx.db).await?;
    }
    if let (Some(prefs), Some(m)) = (b.prefs, ctx.member) {
        let mut m = m.into_active_model();
        m.prefs = Set(json!(prefs));
        m.update(&ctx.db).await?;
    }
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
struct Password {
    current: String,
    password: String,
}

async fn change_password(State(app): State<App>, ctx: Ctx, Body(b): Body<Password>) -> Api<Value> {
    let user = ctx.person()?.clone();
    check_new_password(&b.password)?;
    app.count_try(&user.email)?;
    if !matches(b.current, user.password_hash.clone()).await {
        return Err(error::field("current", "This is not your current password."));
    }
    app.clear_tries(&user.email);
    let id = user.id;
    let mut u = user.into_active_model();
    u.password_hash = Set(hash(b.password).await);
    u.update(&ctx.db).await?;
    // Signs out every other browser.
    sessions::Entity::delete_many()
        .filter(sessions::Column::UserId.eq(id))
        .filter(sessions::Column::Id.ne(ctx.session.unwrap_or_default()))
        .exec(&ctx.db)
        .await?;
    Ok(Json(json!({ "ok": true })))
}

async fn open_invite(db: &impl ConnectionTrait, token: &str) -> Result<invites::Model> {
    invites::Entity::find()
        .filter(invites::Column::TokenHash.eq(secrets::hash_token(token)))
        .filter(invites::Column::ExpiresAt.gt(Utc::now()))
        .one(db)
        .await?
        .ok_or_else(|| error::bad("This invite was used, taken back or has run out. Ask for a new one."))
}

async fn invite(State(app): State<App>, Path(token): Path<String>) -> Api<Value> {
    let i = open_invite(&app.db, &token).await?;
    let store = stores::Entity::find_by_id(i.store_id).one(&app.db).await?.ok_or_else(|| error::missing("store"))?;
    let known = users::Entity::find().filter(users::Column::Email.eq(&i.email)).count(&app.db).await? > 0;
    Ok(Json(json!({ "email": i.email, "role": i.role, "store": store.name, "invited_by": i.invited_by, "has_account": known })))
}

#[derive(Deserialize)]
struct Accept {
    #[serde(default)]
    name: String,
    password: String,
}

async fn accept_invite(State(app): State<App>, Path(token): Path<String>, Body(b): Body<Accept>) -> Result<Response> {
    let tx = app.db.begin().await?;
    let i = open_invite(&tx, &token).await?;
    let user = match users::Entity::find().filter(users::Column::Email.eq(&i.email)).one(&tx).await? {
        Some(u) => {
            app.count_try(&u.email)?;
            if !matches(b.password, u.password_hash.clone()).await {
                return Err(error::field("password", "This is not the password of your account."));
            }
            u
        }
        None => {
            check_new_password(&b.password)?;
            new_user(&tx, i.email.clone(), check_name(&b.name, "name")?, b.password).await?
        }
    };
    let already = members::Entity::find().filter(members::Column::StoreId.eq(i.store_id)).filter(members::Column::UserId.eq(user.id)).count(&tx).await?;
    if already == 0 {
        store_service::add_member(&tx, i.store_id, user.id, &i.role).await?;
        log::write(&tx, i.store_id, &Actor { kind: "person", name: user.name.clone() }, "joined", format!("Joined as {}", i.role), None, None).await?;
    }
    let store = i.store_id;
    i.delete(&tx).await?;
    let session = auth::start_session(&tx, user.id, store).await?;
    tx.commit().await?;
    Ok(signed_in(&app, &session))
}

#[derive(Deserialize)]
struct NewStore {
    name: String,
}

async fn open_store(ctx: Ctx, Body(b): Body<NewStore>) -> Api<Value> {
    let user = ctx.person()?;
    let name = check_name(&b.name, "name")?;
    let tx = ctx.db.begin().await?;
    let store = store_service::open(&tx, &name, user.id).await?;
    use_store(&tx, ctx.session, store.id).await?;
    tx.commit().await?;
    Ok(Json(json!({ "id": store.id })))
}

async fn use_store(db: &impl ConnectionTrait, session: Option<Uuid>, store: Uuid) -> Result<()> {
    let s = sessions::Entity::find_by_id(session.unwrap_or_default()).one(db).await?.ok_or_else(error::signed_out)?;
    let mut s = s.into_active_model();
    s.store_id = Set(store);
    s.update(db).await?;
    Ok(())
}

async fn switch(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    let user = ctx.person()?;
    let member = members::Entity::find().filter(members::Column::StoreId.eq(id)).filter(members::Column::UserId.eq(user.id)).count(&ctx.db).await?;
    if member == 0 {
        return Err(error::missing("store"));
    }
    use_store(&ctx.db, ctx.session, id).await?;
    Ok(Json(json!({ "ok": true })))
}

fn check_prefix(raw: &str) -> Result<String> {
    let p = raw.trim().to_uppercase();
    if (1..=5).contains(&p.len()) && p.chars().all(|c| c.is_ascii_alphanumeric()) { Ok(p) } else { Err(error::field("order_prefix", "Use 1 to 5 letters or digits.")) }
}

#[derive(Deserialize)]
struct StorePatch {
    name: Option<String>,
    order_prefix: Option<String>,
    goal_cents: Option<i64>,
    plan: Option<String>,
}

async fn update_store(ctx: Ctx, Body(b): Body<StorePatch>) -> Api<stores::Model> {
    ctx.need(Role::Admin)?;
    let mut changes = Vec::new();
    let mut s = ctx.store.clone().into_active_model();
    if let Some(name) = b.name {
        s.name = Set(check_name(&name, "name")?);
        changes.push("name");
    }
    if let Some(prefix) = b.order_prefix {
        s.order_prefix = Set(check_prefix(&prefix)?);
        changes.push("order prefix");
    }
    if let Some(goal) = b.goal_cents {
        if !(100..=100_000_000_000).contains(&goal) {
            return Err(error::field("goal_cents", "Enter a weekly goal of at least $1."));
        }
        s.goal_cents = Set(goal);
        changes.push("weekly goal");
    }
    if let Some(plan) = b.plan {
        ctx.need(Role::Owner)?;
        if !["starter", "growth", "scale"].contains(&plan.as_str()) {
            return Err(error::field("plan", "Pick one of the three plans."));
        }
        let people = members::Entity::find().filter(members::Column::StoreId.eq(ctx.store.id)).count(&ctx.db).await?;
        let seats = crate::core::roles::seats(&plan);
        if people > seats {
            return Err(error::conflict(format!("This plan has {seats} seats and your team has {people} people. Remove some first.")));
        }
        s.plan = Set(plan);
        changes.push("plan");
    }
    let saved = s.update(&ctx.db).await?;
    if !changes.is_empty() {
        log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "changed", format!("Store settings: {}", changes.join(", ")), Some("/app/settings".into()), None).await?;
    }
    Ok(Json(saved))
}

#[derive(Deserialize)]
struct Setup {
    order_prefix: String,
    goal_cents: i64,
    channels: Vec<String>,
    order_limit_cents: i64,
    refund_limit_cents: i64,
    price_percent: i32,
    /// Agents that should be on.
    agents: Vec<String>,
    /// Lets those agents act without a person, inside the limits.
    #[serde(default)]
    alone: bool,
    /// Fill the store with made-up products and orders.
    sample: bool,
}

async fn setup(ctx: Ctx, Body(b): Body<Setup>) -> Api<Value> {
    ctx.need(Role::Owner)?;
    if ctx.store.onboarded {
        return Err(error::conflict("This store is already set up."));
    }
    if b.order_limit_cents < 0 || b.refund_limit_cents < 0 || !(0..=90).contains(&b.price_percent) || b.goal_cents < 100 {
        return Err(error::bad("One of the limits is out of range."));
    }
    let sid = ctx.store.id;
    let tx = ctx.db.begin().await?;
    for kind in &b.channels {
        let have = channels::Entity::find().filter(channels::Column::StoreId.eq(sid)).filter(channels::Column::Kind.eq(kind)).count(&tx).await?;
        if let Some(c) = store_service::channel(sid, kind).filter(|_| have == 0) {
            c.insert(&tx).await?;
        }
    }
    for a in agents::Entity::find().filter(agents::Column::StoreId.eq(sid)).all(&tx).await? {
        let kind = a.kind.clone();
        let mut a = a.into_active_model();
        a.paused = Set(!b.agents.contains(&kind));
        a.auto_approve = Set(b.alone && b.agents.contains(&kind));
        match kind.as_str() {
            "stock" => a.amount_limit_cents = Set(b.order_limit_cents),
            "care" => a.amount_limit_cents = Set(b.refund_limit_cents),
            "pricing" => a.percent_limit = Set(b.price_percent),
            _ => {}
        }
        a.update(&tx).await?;
    }
    if b.sample && products::Entity::find().filter(products::Column::StoreId.eq(sid)).count(&tx).await? == 0 {
        seed::fill(&tx, &ctx.store).await?;
    }
    let mut s = stores::Entity::find_by_id(sid).one(&tx).await?.ok_or_else(|| error::missing("store"))?.into_active_model();
    s.order_prefix = Set(check_prefix(&b.order_prefix)?);
    s.goal_cents = Set(b.goal_cents);
    s.onboarded = Set(true);
    s.update(&tx).await?;
    log::write(&tx, sid, &Actor::from(&ctx), "opened", "Set up the store and its guardrails", None, None).await?;
    tx.commit().await?;
    let report = runner::run(&ctx.db, sid, None).await?;
    Ok(Json(json!(report)))
}
