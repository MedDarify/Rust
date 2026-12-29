use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{CurrentUser, COMPANY_ADMIN},
        audit::{self, Event},
        error::{AppError, AppResult},
        password,
        rate_limit::LoginLimiter,
        validate,
    },
    models::{ChangePassword, Credentials, Employee, Register, Session, UpdateProfile},
    services::{company_service, employee_service},
};

/// Id and token version: what a session cookie is made of.
pub type SessionKey = (Uuid, i32);

pub async fn login(pool: &PgPool, limiter: &LoginLimiter, payload: Credentials) -> AppResult<SessionKey> {
    let name = payload.username.trim().to_lowercase();
    limiter.check(&name)?;

    let row: Option<(Uuid, i32, String, Uuid, String)> = sqlx::query_as(
        "SELECT id, token_version, password, company_id, firstname || ' ' || lastname
         FROM employees WHERE (lower(username) = $1 OR lower(email) = $1) AND is_active",
    )
    .bind(&name)
    .fetch_optional(pool)
    .await?;
    let stored = row.as_ref().map(|row| row.2.clone());
    if !password::verify(payload.password, stored).await? {
        limiter.failed(&name);
        return Err(AppError::Unauthorized("Wrong username or password."));
    }
    let Some((id, version, _, company_id, full_name)) = row else {
        return Err(AppError::Unauthorized("Wrong username or password."));
    };
    limiter.succeeded(&name);

    let mut tx = pool.begin().await?;
    sqlx::query("UPDATE employees SET last_login_at = now() WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record_as(&mut *tx, id, &full_name, Event {
        company_id: Some(company_id),
        action: "sign_in",
        entity: "session",
        entity_id: None,
        summary: "Signed in".into(),
    })
    .await?;
    tx.commit().await?;
    Ok((id, version))
}

/// Creates the company, its first building and department, and an admin
/// account, or nothing at all.
pub async fn register(pool: &PgPool, payload: Register) -> AppResult<SessionKey> {
    let company = validate::required("Company name", &payload.company_name, 120)?;
    let about = validate::limited("Description", &payload.company_description.unwrap_or_default(), 1000)?;
    let building = validate::required("Building name", &payload.building_name, 120)?;
    let address = validate::limited("Address", &payload.building_address.unwrap_or_default(), 300)?;
    let department = validate::required("Department name", &payload.department_name, 120)?;
    let more_departments = other_departments(&department, &payload.more_departments)?;
    let firstname = validate::required("First name", &payload.firstname, 80)?;
    let lastname = validate::required("Last name", &payload.lastname, 80)?;
    let username = validate::username(&payload.username)?;
    let email = validate::email(&payload.email)?;
    let phone = validate::limited("Phone", &payload.phone.unwrap_or_default(), 40)?;
    let age = validate::age(payload.age)?;
    validate::password(&payload.password)?;
    let hash = password::hash(payload.password).await?;

    let mut tx = pool.begin().await?;
    let company_id: Uuid = sqlx::query_scalar("INSERT INTO companies (name, description) VALUES ($1, $2) RETURNING id")
        .bind(&company)
        .bind(about)
        .fetch_one(&mut *tx)
        .await?;
    let building_id: Uuid =
        sqlx::query_scalar("INSERT INTO buildings (company_id, name, address) VALUES ($1, $2, $3) RETURNING id")
            .bind(company_id)
            .bind(building)
            .bind(address)
            .fetch_one(&mut *tx)
            .await?;
    let department_id: Uuid =
        sqlx::query_scalar("INSERT INTO departments (building_id, name) VALUES ($1, $2) RETURNING id")
            .bind(building_id)
            .bind(department)
            .fetch_one(&mut *tx)
            .await?;
    sqlx::query("INSERT INTO departments (building_id, name) SELECT $1, unnest($2::text[])")
        .bind(building_id)
        .bind(more_departments)
        .execute(&mut *tx)
        .await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO employees (company_id, building_id, department_id, firstname, lastname,
                                username, password, email, phone, age, last_login_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now()) RETURNING id",
    )
    .bind(company_id)
    .bind(building_id)
    .bind(department_id)
    .bind(&firstname)
    .bind(&lastname)
    .bind(username)
    .bind(hash)
    .bind(email)
    .bind(phone)
    .bind(age)
    .fetch_one(&mut *tx)
    .await?;
    sqlx::query("UPDATE departments SET admin_id = $2, manager_id = $2 WHERE id = $1")
        .bind(department_id)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("INSERT INTO employee_roles (employee_id, role_id) SELECT $1, id FROM roles WHERE name = $2")
        .bind(id)
        .bind(COMPANY_ADMIN)
        .execute(&mut *tx)
        .await?;
    audit::record_as(&mut *tx, id, &format!("{firstname} {lastname}"), Event {
        company_id: Some(company_id),
        action: "create",
        entity: "company",
        entity_id: Some(company_id),
        summary: format!("Set up {company}"),
    })
    .await?;
    tx.commit().await?;
    Ok((id, 0))
}

/// Checks the departments after the first one. Each name may appear once.
fn other_departments(first: &str, names: &[String]) -> AppResult<Vec<String>> {
    const MAX: usize = 19;
    if names.len() > MAX {
        return Err(AppError::bad("Start with 20 departments at most. You can add more later."));
    }
    let mut seen = vec![first.to_lowercase()];
    names
        .iter()
        .map(|name| {
            let name = validate::required("Department name", name, 120)?;
            let key = name.to_lowercase();
            if seen.contains(&key) {
                return Err(AppError::bad("Two departments have the same name."));
            }
            seen.push(key);
            Ok(name)
        })
        .collect()
}

pub async fn session(pool: &PgPool, user: &CurrentUser) -> AppResult<Session> {
    let mut permissions: Vec<String> = user.permissions.iter().cloned().collect();
    permissions.sort();
    Ok(Session {
        employee: employee_service::get_by_id(pool, user, user.id).await?,
        company: company_service::get_by_id(pool, user, user.company_id).await?,
        permissions,
        is_super: user.is_super(),
    })
}

pub async fn update_profile(pool: &PgPool, user: &CurrentUser, payload: UpdateProfile) -> AppResult<Employee> {
    let current = employee_service::get_by_id(pool, user, user.id).await?;
    let firstname = validate::required("First name", payload.firstname.as_deref().unwrap_or(&current.firstname), 80)?;
    let lastname = validate::required("Last name", payload.lastname.as_deref().unwrap_or(&current.lastname), 80)?;
    let email = validate::email(payload.email.as_deref().unwrap_or(&current.email))?;
    let phone = validate::limited("Phone", payload.phone.as_deref().unwrap_or(&current.phone), 40)?;

    let mut tx = pool.begin().await?;
    sqlx::query("UPDATE employees SET firstname = $2, lastname = $3, email = $4, phone = $5 WHERE id = $1")
        .bind(user.id)
        .bind(firstname)
        .bind(lastname)
        .bind(email)
        .bind(phone)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(user.company_id),
        action: "update",
        entity: "employee",
        entity_id: Some(user.id),
        summary: "Updated their own profile".into(),
    })
    .await?;
    tx.commit().await?;
    employee_service::get_by_id(pool, user, user.id).await
}

/// Ends every other session of this person.
pub async fn change_password(pool: &PgPool, user: &CurrentUser, payload: ChangePassword) -> AppResult<SessionKey> {
    let stored: String = sqlx::query_scalar("SELECT password FROM employees WHERE id = $1")
        .bind(user.id)
        .fetch_one(pool)
        .await?;
    if !password::verify(payload.current_password, Some(stored)).await? {
        return Err(AppError::bad("Your current password is not right."));
    }
    validate::password(&payload.new_password)?;
    let hash = password::hash(payload.new_password).await?;

    let mut tx = pool.begin().await?;
    let version: i32 = sqlx::query_scalar(
        "UPDATE employees SET password = $2, token_version = token_version + 1 WHERE id = $1 RETURNING token_version",
    )
    .bind(user.id)
    .bind(hash)
    .fetch_one(&mut *tx)
    .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(user.company_id),
        action: "update",
        entity: "session",
        entity_id: None,
        summary: "Changed their password".into(),
    })
    .await?;
    tx.commit().await?;
    Ok((user.id, version))
}

#[cfg(test)]
mod tests {
    use super::other_departments;

    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|name| name.to_string()).collect()
    }

    #[test]
    fn trims_and_keeps_order() {
        let found = other_departments("Kitchen", &names(&[" Sales ", "Finance"])).unwrap();
        assert_eq!(found, ["Sales", "Finance"]);
        assert!(other_departments("Kitchen", &[]).unwrap().is_empty());
    }

    #[test]
    fn refuses_repeats_blanks_and_too_many() {
        assert!(other_departments("Kitchen", &names(&["kitchen"])).is_err());
        assert!(other_departments("Kitchen", &names(&["Sales", "SALES"])).is_err());
        assert!(other_departments("Kitchen", &names(&["  "])).is_err());
        let many: Vec<String> = (0..20).map(|n| n.to_string()).collect();
        assert!(other_departments("Kitchen", &many).is_err());
    }
}
