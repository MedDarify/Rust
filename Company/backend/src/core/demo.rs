use sqlx::PgPool;

use super::{
    error::{AppError, AppResult},
    password, validate,
};

/// Fills an empty installation with sample data, once, and gives the sample
/// people a password so you can sign in as any of them.
///
/// Never turn this on for a real company: everyone shares one password.
pub async fn load(pool: &PgPool, demo_password: &str) -> AppResult<()> {
    let loaded: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM activity_logs WHERE entity = 'demo')")
        .fetch_one(pool)
        .await?;
    if loaded {
        tracing::info!("demo data already loaded");
        return Ok(());
    }
    validate::password(demo_password)?;
    let hash = password::hash(demo_password.to_string()).await?;

    let mut tx = pool.begin().await?;
    sqlx::raw_sql(include_str!("demo.sql")).execute(&mut *tx).await?;
    // Only accounts without a real password: nobody's own password is replaced.
    let accounts = sqlx::query("UPDATE employees SET password = $1 WHERE password NOT LIKE '$argon2%'")
        .bind(hash)
        .execute(&mut *tx)
        .await?;
    tx.commit().await.map_err(AppError::from)?;
    tracing::warn!(
        accounts = accounts.rows_affected(),
        "demo data loaded; sample accounts share DEMO_PASSWORD"
    );
    Ok(())
}
