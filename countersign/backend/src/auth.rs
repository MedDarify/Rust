//! Who is calling. `Ctx` is an extractor, so a route that asks for it can't be
//! reached without a valid session or key.
use crate::core::{roles::Role, secrets};
use crate::entities::{api_keys, members, sessions, stores, users};
use crate::error::{self, AppError, Result};
use crate::state::App;
use axum::extract::FromRequestParts;
use axum::http::{Method, header, request::Parts};
use chrono::{Duration, Utc};
use sea_orm::*;
use uuid::Uuid;

pub const COOKIE: &str = "countersign_session";
const DAYS: i64 = 14;

pub struct Ctx {
    pub db: DatabaseConnection,
    pub store: stores::Model,
    pub role: Role,
    /// None when a script calls with an API key.
    pub user: Option<users::Model>,
    pub member: Option<members::Model>,
    pub session: Option<Uuid>,
    /// Shown in the work log.
    pub name: String,
}

impl Ctx {
    pub fn need(&self, role: Role) -> Result<()> {
        if self.role >= role { Ok(()) } else { Err(error::forbidden()) }
    }

    pub fn person(&self) -> Result<&users::Model> {
        self.user.as_ref().ok_or_else(error::forbidden)
    }
}

pub fn cookie(app: &App, token: &str) -> String {
    let secure = if app.config.cookie_secure { "; Secure" } else { "" };
    format!("{COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={}{secure}", DAYS * 86_400)
}

pub fn no_cookie() -> String {
    format!("{COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0")
}

/// Saves a new session and returns the token for the cookie.
pub async fn start_session(db: &impl ConnectionTrait, user_id: Uuid, store_id: Uuid) -> Result<String> {
    let (token, token_hash) = secrets::token();
    let now = Utc::now();
    sessions::ActiveModel {
        id: Set(Uuid::new_v4()),
        token_hash: Set(token_hash),
        user_id: Set(user_id),
        store_id: Set(store_id),
        expires_at: Set(now + Duration::days(DAYS)),
        created_at: Set(now),
    }
    .insert(db)
    .await?;
    Ok(token)
}

fn session_token(parts: &Parts) -> Option<&str> {
    parts
        .headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|c| c.trim().strip_prefix(COOKIE)?.strip_prefix('='))
}

impl FromRequestParts<App> for Ctx {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self> {
        let db = app.db.clone();
        let now = Utc::now();
        let bearer = parts.headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()).and_then(|v| v.strip_prefix("Bearer "));
        if let Some(key) = bearer {
            let key = api_keys::Entity::find()
                .filter(api_keys::Column::KeyHash.eq(secrets::hash_token(key.trim())))
                .filter(api_keys::Column::RevokedAt.is_null())
                .one(&db)
                .await?
                .ok_or_else(error::signed_out)?;
            if parts.method != Method::GET {
                return Err(error::forbidden());
            }
            let store = stores::Entity::find_by_id(key.store_id).one(&db).await?.ok_or_else(error::signed_out)?;
            let name = format!("Key {}", key.name);
            let mut key = key.into_active_model();
            key.last_used_at = Set(Some(now));
            key.update(&db).await?;
            return Ok(Self { db, store, role: Role::Viewer, user: None, member: None, session: None, name });
        }

        let token = session_token(parts).ok_or_else(error::signed_out)?;
        let session = sessions::Entity::find()
            .filter(sessions::Column::TokenHash.eq(secrets::hash_token(token)))
            .filter(sessions::Column::ExpiresAt.gt(now))
            .one(&db)
            .await?
            .ok_or_else(error::signed_out)?;
        // The role is read on every request, so a change or removal counts at once.
        let member = members::Entity::find()
            .filter(members::Column::StoreId.eq(session.store_id))
            .filter(members::Column::UserId.eq(session.user_id))
            .one(&db)
            .await?
            .ok_or_else(error::signed_out)?;
        let user = users::Entity::find_by_id(session.user_id).one(&db).await?.ok_or_else(error::signed_out)?;
        let store = stores::Entity::find_by_id(session.store_id).one(&db).await?.ok_or_else(error::signed_out)?;
        Ok(Self {
            db,
            store,
            role: Role::parse(&member.role).ok_or_else(error::forbidden)?,
            name: user.name.clone(),
            user: Some(user),
            member: Some(member),
            session: Some(session.id),
        })
    }
}
