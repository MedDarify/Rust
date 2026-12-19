use sqlx::PgPool;
use uuid::Uuid;

use crate::models::{CreateDepartment, Department};

pub async fn list(pool: &PgPool) -> Result<Vec<Department>, sqlx::Error> {
    sqlx::query_as::<_, Department>("SELECT * FROM departments ORDER BY created_at DESC")
        .fetch_all(pool)
        .await
}

pub async fn create(pool: &PgPool, payload: CreateDepartment) -> Result<Department, sqlx::Error> {
    sqlx::query_as::<_, Department>(
        "INSERT INTO departments (building_id, name, description) VALUES ($1, $2, $3) RETURNING *",
    )
    .bind(payload.building_id)
    .bind(payload.name)
    .bind(payload.description.unwrap_or_default())
    .fetch_one(pool)
    .await
}

pub async fn delete(pool: &PgPool, id: Uuid) -> Result<bool, sqlx::Error> {
    let result = sqlx::query("DELETE FROM departments WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}