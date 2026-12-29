use sqlx::PgPool;

use crate::core::rate_limit::LoginLimiter;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub jwt_secret: String,
    /// Send the session cookie over HTTPS only.
    pub cookie_secure: bool,
    pub login_limiter: LoginLimiter,
}
