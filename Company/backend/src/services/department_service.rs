use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{Can, CurrentUser},
        audit::{self, Event},
        error::{AppError, AppResult},
        validate,
    },
    models::{CreateDepartment, Department, UpdateDepartment},
    services::building_service,
};

const SELECT: &str = "SELECT d.*, b.company_id, b.name AS building_name,
        a.firstname || ' ' || a.lastname AS admin_name,
        m.firstname || ' ' || m.lastname AS manager_name,
        o.firstname || ' ' || o.lastname AS product_owner_name,
        (SELECT count(*) FROM employees e WHERE e.department_id = d.id) AS employee_count,
        (SELECT count(*) FROM tasks t JOIN employees e ON e.id = t.assigned_to
         WHERE e.department_id = d.id AND t.status <> 'DONE') AS open_task_count
     FROM departments d
     JOIN buildings b ON b.id = d.building_id
     LEFT JOIN employees a ON a.id = d.admin_id
     LEFT JOIN employees m ON m.id = d.manager_id
     LEFT JOIN employees o ON o.id = d.product_owner_id";

pub async fn list(pool: &PgPool, user: &CurrentUser, company_id: Option<Uuid>) -> AppResult<Vec<Department>> {
    Ok(sqlx::query_as(&format!(
        "{SELECT} WHERE ($1::uuid IS NULL OR b.company_id = $1) ORDER BY d.name"
    ))
    .bind(user.scope(company_id))
    .fetch_all(pool)
    .await?)
}

pub async fn get_by_id(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<Department> {
    let department: Department = sqlx::query_as(&format!("{SELECT} WHERE d.id = $1"))
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound("Department"))?;
    user.require_company(department.company_id, "Department")?;
    Ok(department)
}

pub async fn create(pool: &PgPool, user: &CurrentUser, payload: CreateDepartment) -> AppResult<Department> {
    user.require(Can::ManageDepartments)?;
    let building = building_service::get_by_id(pool, user, payload.building_id).await?;
    let name = validate::required("Department name", &payload.name, 120)?;
    let description = validate::limited("Description", &payload.description.unwrap_or_default(), 1000)?;

    let mut tx = pool.begin().await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO departments (building_id, name, description) VALUES ($1, $2, $3) RETURNING id",
    )
    .bind(building.id)
    .bind(&name)
    .bind(description)
    .fetch_one(&mut *tx)
    .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(building.company_id),
        action: "create",
        entity: "department",
        entity_id: Some(id),
        summary: format!("Added department {name} in {}", building.name),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn update(pool: &PgPool, user: &CurrentUser, id: Uuid, payload: UpdateDepartment) -> AppResult<Department> {
    user.require(Can::ManageDepartments)?;
    let current = get_by_id(pool, user, id).await?;
    let name = validate::required("Department name", payload.name.as_deref().unwrap_or(&current.name), 120)?;
    let description = validate::limited(
        "Description",
        payload.description.as_deref().unwrap_or(&current.description),
        1000,
    )?;
    let building_id = payload.building_id.unwrap_or(current.building_id);
    if building_service::get_by_id(pool, user, building_id).await?.company_id != current.company_id {
        return Err(AppError::bad("That building belongs to another company."));
    }

    let admin = payload.admin_id.unwrap_or(current.admin_id);
    let manager = payload.manager_id.unwrap_or(current.manager_id);
    let owner = payload.product_owner_id.unwrap_or(current.product_owner_id);
    let mut leaders: Vec<Uuid> = [admin, manager, owner].into_iter().flatten().collect();
    leaders.sort();
    leaders.dedup();
    let known: i64 = sqlx::query_scalar("SELECT count(*) FROM employees WHERE id = ANY($1) AND company_id = $2")
        .bind(&leaders)
        .bind(current.company_id)
        .fetch_one(pool)
        .await?;
    if known != leaders.len() as i64 {
        return Err(AppError::bad("Department leads must work at the same company."));
    }

    let mut tx = pool.begin().await?;
    sqlx::query(
        "UPDATE departments SET name = $2, description = $3, building_id = $4,
                admin_id = $5, manager_id = $6, product_owner_id = $7 WHERE id = $1",
    )
    .bind(id)
    .bind(&name)
    .bind(description)
    .bind(building_id)
    .bind(admin)
    .bind(manager)
    .bind(owner)
    .execute(&mut *tx)
    .await?;
    // Its people move with it.
    sqlx::query("UPDATE employees SET building_id = $2 WHERE department_id = $1")
        .bind(id)
        .bind(building_id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(current.company_id),
        action: "update",
        entity: "department",
        entity_id: Some(id),
        summary: format!("Updated department {name}"),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn delete(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<()> {
    user.require(Can::ManageDepartments)?;
    let department = get_by_id(pool, user, id).await?;
    if department.employee_count > 0 {
        return Err(AppError::Conflict(format!(
            "{} still has {} people. Move them to another department first.",
            department.name, department.employee_count
        )));
    }

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM departments WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(department.company_id),
        action: "delete",
        entity: "department",
        entity_id: Some(id),
        summary: format!("Deleted department {}", department.name),
    })
    .await?;
    tx.commit().await?;
    Ok(())
}
