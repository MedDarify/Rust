use sqlx::PgPool;
use uuid::Uuid;

use crate::models::{Building, CreateBuilding};

pub async fn list(pool: &PgPool) -> Result<Vec<Building>, sqlx::Error> {
    sqlx::query_as::<_, Building>("SELECT * FROM buildings ORDER BY created_at DESC")
        .fetch_all(pool)
        .await
}

pub async fn create(pool: &PgPool, payload: CreateBuilding) -> Result<Building, sqlx::Error> {
    sqlx::query_as::<_, Building>(
        "INSERT INTO buildings (company_id, name, address) VALUES ($1, $2, $3) RETURNING *",
    )
    .bind(payload.company_id)
    .bind(payload.name)
    .bind(payload.address.unwrap_or_default())
    .fetch_one(pool)
    .await
}

pub async fn delete(pool: &PgPool, id: Uuid) -> Result<bool, sqlx::Error> {
    let result = sqlx::query("DELETE FROM buildings WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}