use sqlx::PgExecutor;
use uuid::Uuid;

use super::access::CurrentUser;

/// What happened, for the admin activity log.
pub struct Event<'a> {
    pub company_id: Option<Uuid>,
    pub action: &'a str,
    pub entity: &'a str,
    pub entity_id: Option<Uuid>,
    pub summary: String,
}

/// Run this in the same transaction as the change, so neither exists alone.
pub async fn record(
    db: impl PgExecutor<'_>,
    actor: &CurrentUser,
    event: Event<'_>,
) -> Result<(), sqlx::Error> {
    record_as(db, actor.id, &actor.name, event).await
}

pub async fn record_as(
    db: impl PgExecutor<'_>,
    actor_id: Uuid,
    actor_name: &str,
    event: Event<'_>,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO activity_logs (company_id, actor_id, actor_name, action, entity, entity_id, summary)
         VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(event.company_id)
    .bind(actor_id)
    .bind(actor_name)
    .bind(event.action)
    .bind(event.entity)
    .bind(event.entity_id)
    .bind(event.summary)
    .execute(db)
    .await?;
    Ok(())
}
