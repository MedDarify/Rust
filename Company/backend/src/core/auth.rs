use axum::{extract::FromRequestParts, http::request::Parts};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::Utc;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    access::CurrentUser,
    error::{AppError, AppResult},
};
use crate::state::AppState;

const COOKIE: &str = "storey_session";
const SESSION_DAYS: i64 = 7;
const SIGN_IN: AppError = AppError::Unauthorized("Sign in to continue.");

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: Uuid,
    /// Must equal `employees.token_version`.
    ver: i32,
    exp: i64,
}

fn issue(secret: &str, employee_id: Uuid, version: i32) -> AppResult<String> {
    let claims = Claims {
        sub: employee_id,
        ver: version,
        exp: (Utc::now() + chrono::Duration::days(SESSION_DAYS)).timestamp(),
    };
    encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes()))
        .map_err(|error| AppError::Internal(error.to_string()))
}

fn read(secret: &str, token: &str) -> Option<Claims> {
    decode::<Claims>(token, &DecodingKey::from_secret(secret.as_bytes()), &Validation::default())
        .ok()
        .map(|data| data.claims)
}

/// Session cookie. JavaScript can't read it, and other sites can't send it.
pub fn session_cookie(state: &AppState, employee_id: Uuid, version: i32) -> AppResult<Cookie<'static>> {
    Ok(cookie(
        state,
        issue(&state.jwt_secret, employee_id, version)?,
        SESSION_DAYS,
    ))
}

pub fn cleared_cookie(state: &AppState) -> Cookie<'static> {
    cookie(state, String::new(), 0)
}

fn cookie(state: &AppState, value: String, days: i64) -> Cookie<'static> {
    let mut cookie = Cookie::new(COOKIE, value);
    cookie.set_http_only(true);
    cookie.set_same_site(SameSite::Lax);
    cookie.set_secure(state.cookie_secure);
    cookie.set_path("/");
    cookie.set_max_age(time::Duration::days(days));
    cookie
}

#[derive(sqlx::FromRow)]
struct UserRow {
    company_id: Uuid,
    department_id: Uuid,
    name: String,
    token_version: i32,
    roles: Vec<String>,
    permissions: Vec<String>,
}

/// Loads an active employee with their roles and effective permissions
/// (those of their roles plus those given to them directly).
async fn load(pool: &PgPool, id: Uuid) -> AppResult<Option<(CurrentUser, i32)>> {
    let row = sqlx::query_as::<_, UserRow>(
        "SELECT e.company_id, e.department_id, e.firstname || ' ' || e.lastname AS name, e.token_version,
                ARRAY(SELECT r.name FROM employee_roles er JOIN roles r ON r.id = er.role_id
                      WHERE er.employee_id = e.id ORDER BY r.name) AS roles,
                ARRAY(SELECT p.name FROM employee_permissions ep JOIN permissions p ON p.id = ep.permission_id
                      WHERE ep.employee_id = e.id
                      UNION
                      SELECT p.name FROM employee_roles er
                      JOIN role_permissions rp ON rp.role_id = er.role_id
                      JOIN permissions p ON p.id = rp.permission_id
                      WHERE er.employee_id = e.id) AS permissions
         FROM employees e WHERE e.id = $1 AND e.is_active",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|row| {
        (
            CurrentUser {
                id,
                company_id: row.company_id,
                department_id: row.department_id,
                name: row.name,
                roles: row.roles,
                permissions: row.permissions.into_iter().collect(),
            },
            row.token_version,
        )
    }))
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, AppError> {
        let jar = CookieJar::from_headers(&parts.headers);
        let claims = jar
            .get(COOKIE)
            .and_then(|cookie| read(&state.jwt_secret, cookie.value()))
            .ok_or(SIGN_IN)?;
        match load(&state.pool, claims.sub).await? {
            Some((user, version)) if version == claims.ver => Ok(user),
            _ => Err(SIGN_IN),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "0123456789abcdef0123456789abcdef";

    #[test]
    fn tokens_only_open_with_the_right_secret() {
        let id = Uuid::new_v4();
        let token = issue(SECRET, id, 3).unwrap();
        let claims = read(SECRET, &token).unwrap();
        assert_eq!((claims.sub, claims.ver), (id, 3));
        assert!(read("another-secret-another-secret-123", &token).is_none());
        assert!(read(SECRET, "not.a.token").is_none());
    }

    #[test]
    fn expired_tokens_are_refused() {
        let claims = Claims {
            sub: Uuid::new_v4(),
            ver: 0,
            exp: (Utc::now() - chrono::Duration::hours(1)).timestamp(),
        };
        let token = encode(&Header::default(), &claims, &EncodingKey::from_secret(SECRET.as_bytes())).unwrap();
        assert!(read(SECRET, &token).is_none());
    }
}
