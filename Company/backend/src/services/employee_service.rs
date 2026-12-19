use sqlx::PgPool;
use uuid::Uuid;

use crate::models::{CreateEmployee, Employee};

pub async fn list(pool: &PgPool) -> Result<Vec<Employee>, sqlx::Error> {
    sqlx::query_as::<_, Employee>("SELECT * FROM employees ORDER BY created_at DESC")
        .fetch_all(pool)
        .await
}

pub async fn create(pool: &PgPool, payload: CreateEmployee) -> Result<Employee, sqlx::Error> {
    sqlx::query_as::<_, Employee>(
        "INSERT INTO employees (
            company_id, building_id, department_id,
            firstname, lastname, username, password, email, phone, age, salary
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *",
    )
    .bind(payload.company_id)
    .bind(payload.building_id)
    .bind(payload.department_id)
    .bind(payload.firstname)
    .bind(payload.lastname)
    .bind(payload.username)
    .bind(payload.password)
    .bind(payload.email)
    .bind(payload.phone.unwrap_or_default())
    .bind(payload.age)
    .bind(payload.salary)
    .fetch_one(pool)
    .await
}

pub async fn delete(pool: &PgPool, id: Uuid) -> Result<bool, sqlx::Error> {
    let result = sqlx::query("DELETE FROM employees WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}