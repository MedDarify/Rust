use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{Can, CurrentUser},
        audit::{self, Event},
        error::{AppError, AppResult},
        validate,
    },
    models::{Company, CreateCompany, UpdateCompany},
};

const SELECT: &str = "SELECT c.*,
        (SELECT count(*) FROM buildings b WHERE b.company_id = c.id) AS building_count,
        (SELECT count(*) FROM employees e WHERE e.company_id = c.id) AS employee_count
     FROM companies c";

pub async fn list(pool: &PgPool, user: &CurrentUser) -> AppResult<Vec<Company>> {
    Ok(sqlx::query_as(&format!(
        "{SELECT} WHERE ($1::uuid IS NULL OR c.id = $1) ORDER BY c.name"
    ))
    .bind(user.scope(None))
    .fetch_all(pool)
    .await?)
}

pub async fn get_by_id(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<Company> {
    user.require_company(id, "Company")?;
    sqlx::query_as(&format!("{SELECT} WHERE c.id = $1"))
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound("Company"))
}

pub async fn create(pool: &PgPool, user: &CurrentUser, payload: CreateCompany) -> AppResult<Company> {
    user.require_super()?;
    let name = validate::required("Company name", &payload.name, 120)?;
    let description = validate::limited("Description", &payload.description.unwrap_or_default(), 1000)?;

    let mut tx = pool.begin().await?;
    let id: Uuid = sqlx::query_scalar("INSERT INTO companies (name, description) VALUES ($1, $2) RETURNING id")
        .bind(&name)
        .bind(description)
        .fetch_one(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(id),
        action: "create",
        entity: "company",
        entity_id: Some(id),
        summary: format!("Created company {name}"),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn update(pool: &PgPool, user: &CurrentUser, id: Uuid, payload: UpdateCompany) -> AppResult<Company> {
    user.require(Can::ManageCompany)?;
    let current = get_by_id(pool, user, id).await?;
    let name = validate::required("Company name", payload.name.as_deref().unwrap_or(&current.name), 120)?;
    let description = validate::limited(
        "Description",
        payload.description.as_deref().unwrap_or(&current.description),
        1000,
    )?;

    let mut tx = pool.begin().await?;
    sqlx::query("UPDATE companies SET name = $2, description = $3 WHERE id = $1")
        .bind(id)
        .bind(&name)
        .bind(description)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(id),
        action: "update",
        entity: "company",
        entity_id: Some(id),
        summary: format!("Updated company {name}"),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

/// Deletes the company and everything in it.
pub async fn delete(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<()> {
    user.require_super()?;
    if id == user.company_id {
        return Err(AppError::Conflict("You can't delete the company you belong to.".into()));
    }
    let company = get_by_id(pool, user, id).await?;

    let mut tx = pool.begin().await?;
    // Tasks and employees go first: other rows are not allowed to vanish under them.
    sqlx::query(
        "DELETE FROM tasks t USING employees e
         WHERE e.company_id = $1 AND (e.id = t.assigned_to OR e.id = t.assigned_by)",
    )
    .bind(id)
    .execute(&mut *tx)
    .await?;
    sqlx::query("DELETE FROM employees WHERE company_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM companies WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: None,
        action: "delete",
        entity: "company",
        entity_id: Some(id),
        summary: format!("Deleted company {}", company.name),
    })
    .await?;
    tx.commit().await?;
    Ok(())
}
