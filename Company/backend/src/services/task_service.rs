use sqlx::PgPool;
use uuid::Uuid;

use crate::models::{CreateTask, Task, TaskStatus};

pub async fn list(pool: &PgPool) -> Result<Vec<Task>, sqlx::Error> {
    sqlx::query_as::<_, Task>("SELECT * FROM tasks ORDER BY created_at DESC")
        .fetch_all(pool)
        .await
}

pub async fn create(pool: &PgPool, payload: CreateTask) -> Result<Task, sqlx::Error> {
    sqlx::query_as::<_, Task>(
        "INSERT INTO tasks (title, description, status, assigned_by, assigned_to)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *",
    )
    .bind(payload.title)
    .bind(payload.description.unwrap_or_default())
    .bind(payload.status.unwrap_or(TaskStatus::Todo))
    .bind(payload.assigned_by)
    .bind(payload.assigned_to)
    .fetch_one(pool)
    .await
}

pub async fn delete(pool: &PgPool, id: Uuid) -> Result<bool, sqlx::Error> {
    let result = sqlx::query("DELETE FROM tasks WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}