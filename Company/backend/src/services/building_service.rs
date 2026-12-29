use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{Can, CurrentUser},
        audit::{self, Event},
        error::{AppError, AppResult},
        validate,
    },
    models::{Building, CreateBuilding, UpdateBuilding},
};

const SELECT: &str = "SELECT b.*, c.name AS company_name,
        (SELECT count(*) FROM departments d WHERE d.building_id = b.id) AS department_count,
        (SELECT count(*) FROM employees e WHERE e.building_id = b.id) AS employee_count
     FROM buildings b JOIN companies c ON c.id = b.company_id";

pub async fn list(pool: &PgPool, user: &CurrentUser, company_id: Option<Uuid>) -> AppResult<Vec<Building>> {
    Ok(sqlx::query_as(&format!(
        "{SELECT} WHERE ($1::uuid IS NULL OR b.company_id = $1) ORDER BY b.name"
    ))
    .bind(user.scope(company_id))
    .fetch_all(pool)
    .await?)
}

pub async fn get_by_id(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<Building> {
    let building: Building = sqlx::query_as(&format!("{SELECT} WHERE b.id = $1"))
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound("Building"))?;
    user.require_company(building.company_id, "Building")?;
    Ok(building)
}

pub async fn create(pool: &PgPool, user: &CurrentUser, payload: CreateBuilding) -> AppResult<Building> {
    user.require(Can::ManageBuildings)?;
    let company_id = payload.company_id.unwrap_or(user.company_id);
    user.require_company(company_id, "Company")?;
    let name = validate::required("Building name", &payload.name, 120)?;
    let address = validate::limited("Address", &payload.address.unwrap_or_default(), 300)?;

    let mut tx = pool.begin().await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO buildings (company_id, name, address) VALUES ($1, $2, $3) RETURNING id",
    )
    .bind(company_id)
    .bind(&name)
    .bind(address)
    .fetch_one(&mut *tx)
    .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(company_id),
        action: "create",
        entity: "building",
        entity_id: Some(id),
        summary: format!("Added building {name}"),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn update(pool: &PgPool, user: &CurrentUser, id: Uuid, payload: UpdateBuilding) -> AppResult<Building> {
    user.require(Can::ManageBuildings)?;
    let current = get_by_id(pool, user, id).await?;
    let name = validate::required("Building name", payload.name.as_deref().unwrap_or(&current.name), 120)?;
    let address = validate::limited("Address", payload.address.as_deref().unwrap_or(&current.address), 300)?;

    let mut tx = pool.begin().await?;
    sqlx::query("UPDATE buildings SET name = $2, address = $3 WHERE id = $1")
        .bind(id)
        .bind(&name)
        .bind(address)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(current.company_id),
        action: "update",
        entity: "building",
        entity_id: Some(id),
        summary: format!("Updated building {name}"),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn delete(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<()> {
    user.require(Can::ManageBuildings)?;
    let building = get_by_id(pool, user, id).await?;
    if building.employee_count > 0 {
        return Err(AppError::Conflict(format!(
            "{} still has {} people. Move them to another department first.",
            building.name, building.employee_count
        )));
    }

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM buildings WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(building.company_id),
        action: "delete",
        entity: "building",
        entity_id: Some(id),
        summary: format!("Deleted building {}", building.name),
    })
    .await?;
    tx.commit().await?;
    Ok(())
}
