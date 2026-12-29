use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{CurrentUser, SUPER_ADMIN},
        audit::{self, Event},
        error::{AppError, AppResult},
    },
    models::Role,
};

/// Member counts only cover companies the reader can see.
pub async fn list(pool: &PgPool, user: &CurrentUser, company_id: Option<Uuid>) -> AppResult<Vec<Role>> {
    Ok(sqlx::query_as(
        "SELECT r.*,
                ARRAY(SELECT p.name FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id
                      WHERE rp.role_id = r.id ORDER BY p.name) AS permissions,
                (SELECT count(*) FROM employee_roles er JOIN employees e ON e.id = er.employee_id
                 WHERE er.role_id = r.id AND ($1::uuid IS NULL OR e.company_id = $1)) AS member_count
         FROM roles r ORDER BY r.name",
    )
    .bind(user.scope(company_id))
    .fetch_all(pool)
    .await?)
}

/// Roles are shared by every company, so only super admins redefine them.
pub async fn set_permissions(pool: &PgPool, user: &CurrentUser, id: Uuid, mut names: Vec<String>) -> AppResult<Role> {
    user.require_super()?;
    names.sort();
    names.dedup();
    let role: String = sqlx::query_scalar("SELECT name FROM roles WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound("Role"))?;
    if role == SUPER_ADMIN {
        return Err(AppError::Conflict("The super admin role always has every permission.".into()));
    }

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM role_permissions WHERE role_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    let added = sqlx::query(
        "INSERT INTO role_permissions (role_id, permission_id) SELECT $1, id FROM permissions WHERE name = ANY($2)",
    )
    .bind(id)
    .bind(&names)
    .execute(&mut *tx)
    .await?;
    if added.rows_affected() != names.len() as u64 {
        return Err(AppError::bad("Unknown permission in the list."));
    }
    audit::record(&mut *tx, user, Event {
        company_id: None,
        action: "update",
        entity: "role",
        entity_id: Some(id),
        summary: format!("Changed what the {} role can do", role.replace('_', " ")),
    })
    .await?;
    tx.commit().await?;

    list(pool, user, None)
        .await?
        .into_iter()
        .find(|role| role.id == id)
        .ok_or(AppError::NotFound("Role"))
}
