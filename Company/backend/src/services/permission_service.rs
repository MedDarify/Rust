use sqlx::PgPool;

use crate::{core::error::AppResult, models::Permission};

pub async fn list(pool: &PgPool) -> AppResult<Vec<Permission>> {
    Ok(sqlx::query_as("SELECT * FROM permissions ORDER BY name ASC")
        .fetch_all(pool)
        .await?)
}
