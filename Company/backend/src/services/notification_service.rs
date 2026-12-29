use sqlx::{PgExecutor, PgPool};
use uuid::Uuid;

use crate::{
    core::{
        access::CurrentUser,
        error::{AppError, AppResult},
    },
    models::Notification,
};

const LATEST: i64 = 100;

pub async fn send(
    db: impl PgExecutor<'_>,
    employee_id: Uuid,
    kind: &str,
    title: &str,
    body: &str,
    link: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO notifications (employee_id, kind, title, body, link) VALUES ($1, $2, $3, $4, $5)")
        .bind(employee_id)
        .bind(kind)
        .bind(title)
        .bind(body)
        .bind(link)
        .execute(db)
        .await?;
    Ok(())
}

/// The newest 100, which is as far back as the notifications page goes.
pub async fn list(pool: &PgPool, user: &CurrentUser) -> AppResult<Vec<Notification>> {
    Ok(sqlx::query_as(
        "SELECT id, kind, title, body, link, read_at, created_at FROM notifications
         WHERE employee_id = $1 ORDER BY created_at DESC LIMIT $2",
    )
    .bind(user.id)
    .bind(LATEST)
    .fetch_all(pool)
    .await?)
}

pub async fn mark_read(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<()> {
    let result =
        sqlx::query("UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND employee_id = $2")
            .bind(id)
            .bind(user.id)
            .execute(pool)
            .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Notification"));
    }
    Ok(())
}

pub async fn mark_all_read(pool: &PgPool, user: &CurrentUser) -> AppResult<()> {
    sqlx::query("UPDATE notifications SET read_at = now() WHERE employee_id = $1 AND read_at IS NULL")
        .bind(user.id)
        .execute(pool)
        .await?;
    Ok(())
}
