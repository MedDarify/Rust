use serde::Serialize;
use sqlx::PgPool;

#[derive(Serialize)]
pub struct Health {
    pub status: &'static str,
    pub database: &'static str,
}

pub async fn check_health(pool: &PgPool) -> Result<Health, Health> {
    match sqlx::query("SELECT 1").execute(pool).await {
        Ok(_) => Ok(Health {
            status: "ok",
            database: "up",
        }),
        Err(error) => {
            tracing::error!(%error, "health check: database unreachable");
            Err(Health {
                status: "degraded",
                database: "down",
            })
        }
    }
}