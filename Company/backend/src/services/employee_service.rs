use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{Can, CurrentUser, EMPLOYEE, SUPER_ADMIN},
        audit::{self, Event},
        error::{AppError, AppResult},
        password, validate,
    },
    models::{CreateEmployee, Employee, UpdateEmployee},
    services::department_service,
};

/// `$1` = may see salaries, `$2` = the reader, who always sees their own.
const SELECT: &str = "SELECT e.id, e.company_id, e.building_id, e.department_id, e.firstname, e.lastname,
        e.username, e.email, e.phone, e.job_title, e.age, e.is_active, e.last_login_at, e.created_at,
        CASE WHEN $1 OR e.id = $2 THEN e.salary END AS salary,
        c.name AS company_name, b.name AS building_name, d.name AS department_name,
        ARRAY(SELECT r.name FROM employee_roles er JOIN roles r ON r.id = er.role_id
              WHERE er.employee_id = e.id ORDER BY r.name) AS roles,
        ARRAY(SELECT p.name FROM employee_permissions ep JOIN permissions p ON p.id = ep.permission_id
              WHERE ep.employee_id = e.id ORDER BY p.name) AS permissions,
        (SELECT count(*) FROM tasks t WHERE t.assigned_to = e.id AND t.status <> 'DONE') AS open_task_count
     FROM employees e
     JOIN companies c ON c.id = e.company_id
     JOIN buildings b ON b.id = e.building_id
     JOIN departments d ON d.id = e.department_id";

pub async fn list(pool: &PgPool, user: &CurrentUser, company_id: Option<Uuid>) -> AppResult<Vec<Employee>> {
    Ok(sqlx::query_as(&format!(
        "{SELECT} WHERE ($3::uuid IS NULL OR e.company_id = $3) ORDER BY e.firstname, e.lastname"
    ))
    .bind(user.can(Can::ManageSalaries))
    .bind(user.id)
    .bind(user.scope(company_id))
    .fetch_all(pool)
    .await?)
}

pub async fn get_by_id(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<Employee> {
    let employee: Employee = sqlx::query_as(&format!("{SELECT} WHERE e.id = $3"))
        .bind(user.can(Can::ManageSalaries))
        .bind(user.id)
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound("Employee"))?;
    user.require_company(employee.company_id, "Employee")?;
    Ok(employee)
}

pub async fn create(pool: &PgPool, user: &CurrentUser, payload: CreateEmployee) -> AppResult<Employee> {
    user.require(Can::ManagePeople)?;
    let department = department_service::get_by_id(pool, user, payload.department_id).await?;
    let firstname = validate::required("First name", &payload.firstname, 80)?;
    let lastname = validate::required("Last name", &payload.lastname, 80)?;
    let username = validate::username(&payload.username)?;
    let email = validate::email(&payload.email)?;
    let phone = validate::limited("Phone", &payload.phone.unwrap_or_default(), 40)?;
    let job_title = validate::limited("Job title", &payload.job_title.unwrap_or_default(), 120)?;
    let age = validate::age(payload.age)?;
    let salary = validate::salary(payload.salary.unwrap_or(0.0))?;
    if salary > 0.0 {
        user.require(Can::ManageSalaries)?;
    }
    validate::password(&payload.password)?;
    let hash = password::hash(payload.password).await?;

    let mut tx = pool.begin().await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO employees (
            company_id, building_id, department_id, firstname, lastname,
            username, password, email, phone, job_title, age, salary
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id",
    )
    .bind(department.company_id)
    .bind(department.building_id)
    .bind(department.id)
    .bind(&firstname)
    .bind(&lastname)
    .bind(username)
    .bind(hash)
    .bind(email)
    .bind(phone)
    .bind(job_title)
    .bind(age)
    .bind(salary)
    .fetch_one(&mut *tx)
    .await?;
    sqlx::query("INSERT INTO employee_roles (employee_id, role_id) SELECT $1, id FROM roles WHERE name = $2")
        .bind(id)
        .bind(EMPLOYEE)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(department.company_id),
        action: "create",
        entity: "employee",
        entity_id: Some(id),
        summary: format!("Added {firstname} {lastname} to {}", department.name),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn update(pool: &PgPool, user: &CurrentUser, id: Uuid, payload: UpdateEmployee) -> AppResult<Employee> {
    let current = get_by_id(pool, user, id).await?;

    // Finance may change pay; everything else needs "manage people".
    let UpdateEmployee {
        department_id,
        firstname,
        lastname,
        email,
        phone,
        job_title,
        age,
        salary,
        is_active,
    } = payload;
    let changes_person = department_id.is_some()
        || firstname.is_some()
        || lastname.is_some()
        || email.is_some()
        || phone.is_some()
        || job_title.is_some()
        || age.is_some()
        || is_active.is_some();
    if changes_person {
        user.require(Can::ManagePeople)?;
        protect_admins(pool, user, &current).await?;
    }
    if salary.is_some() {
        user.require(Can::ManageSalaries)?;
    }
    if is_active == Some(false) && id == user.id {
        return Err(AppError::Conflict("You can't deactivate your own account.".into()));
    }

    let department = department_service::get_by_id(pool, user, department_id.unwrap_or(current.department_id)).await?;
    if department.company_id != current.company_id {
        return Err(AppError::bad("That department belongs to another company."));
    }
    let firstname = validate::required("First name", firstname.as_deref().unwrap_or(&current.firstname), 80)?;
    let lastname = validate::required("Last name", lastname.as_deref().unwrap_or(&current.lastname), 80)?;
    let email = validate::email(email.as_deref().unwrap_or(&current.email))?;
    let phone = validate::limited("Phone", phone.as_deref().unwrap_or(&current.phone), 40)?;
    let job_title = validate::limited("Job title", job_title.as_deref().unwrap_or(&current.job_title), 120)?;
    let age = age.map(validate::age).transpose()?;
    let salary = salary.map(validate::salary).transpose()?;

    let mut tx = pool.begin().await?;
    sqlx::query(
        "UPDATE employees SET firstname = $2, lastname = $3, email = $4, phone = $5, job_title = $6,
                department_id = $7, building_id = $8, age = COALESCE($9, age),
                salary = COALESCE($10, salary), is_active = COALESCE($11, is_active)
         WHERE id = $1",
    )
    .bind(id)
    .bind(&firstname)
    .bind(&lastname)
    .bind(email)
    .bind(phone)
    .bind(job_title)
    .bind(department.id)
    .bind(department.building_id)
    .bind(age)
    .bind(salary)
    .bind(is_active)
    .execute(&mut *tx)
    .await?;
    let summary = match is_active {
        Some(false) if current.is_active => format!("Deactivated {firstname} {lastname}"),
        Some(true) if !current.is_active => format!("Reactivated {firstname} {lastname}"),
        // The amount stays out of the log: not everyone who reads it may see pay.
        _ if salary.is_some() && !changes_person => format!("Changed the salary of {firstname} {lastname}"),
        _ => format!("Updated {firstname} {lastname}"),
    };
    audit::record(&mut *tx, user, Event {
        company_id: Some(current.company_id),
        action: "update",
        entity: "employee",
        entity_id: Some(id),
        summary,
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn delete(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<()> {
    user.require(Can::ManagePeople)?;
    if id == user.id {
        return Err(AppError::Conflict("You can't delete your own account.".into()));
    }
    let employee = get_by_id(pool, user, id).await?;
    protect_admins(pool, user, &employee).await?;

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM employees WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(employee.company_id),
        action: "delete",
        entity: "employee",
        entity_id: Some(id),
        summary: format!("Deleted {} {}", employee.firstname, employee.lastname),
    })
    .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn set_roles(pool: &PgPool, user: &CurrentUser, id: Uuid, names: Vec<String>) -> AppResult<Employee> {
    let employee = access_target(pool, user, id).await?;
    if names.iter().chain(&employee.roles).any(|name| name == SUPER_ADMIN) {
        user.require_super()?;
    }
    let granted: Vec<String> = sqlx::query_scalar(
        "SELECT DISTINCT p.name FROM roles r
         JOIN role_permissions rp ON rp.role_id = r.id
         JOIN permissions p ON p.id = rp.permission_id WHERE r.name = ANY($1)",
    )
    .bind(&names)
    .fetch_all(pool)
    .await?;
    check_grant(user, &granted)?;

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM employee_roles WHERE employee_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    let added = sqlx::query("INSERT INTO employee_roles (employee_id, role_id) SELECT $1, id FROM roles WHERE name = ANY($2)")
        .bind(id)
        .bind(&names)
        .execute(&mut *tx)
        .await?;
    check_known(added.rows_affected(), names, "role")?;
    record_access(&mut tx, user, &employee, "roles").await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn set_permissions(pool: &PgPool, user: &CurrentUser, id: Uuid, names: Vec<String>) -> AppResult<Employee> {
    let employee = access_target(pool, user, id).await?;
    if employee.roles.iter().any(|name| name == SUPER_ADMIN) {
        user.require_super()?;
    }
    check_grant(user, &names)?;

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM employee_permissions WHERE employee_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    let added = sqlx::query(
        "INSERT INTO employee_permissions (employee_id, permission_id) SELECT $1, id FROM permissions WHERE name = ANY($2)",
    )
    .bind(id)
    .bind(&names)
    .execute(&mut *tx)
    .await?;
    check_known(added.rows_affected(), names, "permission")?;
    record_access(&mut tx, user, &employee, "permissions").await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

async fn access_target(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<Employee> {
    user.require(Can::ManageRoles)?;
    if id == user.id {
        return Err(AppError::Conflict("You can't change your own access. Ask another admin.".into()));
    }
    get_by_id(pool, user, id).await
}

fn check_grant(user: &CurrentUser, permissions: &[String]) -> AppResult<()> {
    if user.may_grant(permissions.iter().map(String::as_str)) {
        Ok(())
    } else {
        Err(AppError::Forbidden("You can only give access that you have yourself."))
    }
}

fn check_known(added: u64, mut names: Vec<String>, what: &str) -> AppResult<()> {
    names.sort();
    names.dedup();
    if added == names.len() as u64 {
        Ok(())
    } else {
        Err(AppError::bad(format!("Unknown {what} in the list.")))
    }
}

async fn record_access(
    tx: &mut sqlx::PgConnection,
    user: &CurrentUser,
    employee: &Employee,
    what: &str,
) -> Result<(), sqlx::Error> {
    audit::record(tx, user, Event {
        company_id: Some(employee.company_id),
        action: "update",
        entity: "role",
        entity_id: Some(employee.id),
        summary: format!("Changed the {what} of {} {}", employee.firstname, employee.lastname),
    })
    .await
}

/// Someone who only manages people can't edit or remove an administrator.
async fn protect_admins(pool: &PgPool, user: &CurrentUser, target: &Employee) -> AppResult<()> {
    if target.id == user.id || user.is_super() {
        return Ok(());
    }
    if target.roles.iter().any(|role| role == SUPER_ADMIN) {
        return Err(AppError::Forbidden("Only a super admin can change this person."));
    }
    let is_admin: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM employee_permissions ep JOIN permissions p ON p.id = ep.permission_id
                        WHERE ep.employee_id = $1 AND p.name = 'manage_roles')
             OR EXISTS (SELECT 1 FROM employee_roles er JOIN role_permissions rp ON rp.role_id = er.role_id
                        JOIN permissions p ON p.id = rp.permission_id
                        WHERE er.employee_id = $1 AND p.name = 'manage_roles')",
    )
    .bind(target.id)
    .fetch_one(pool)
    .await?;
    if is_admin && !user.can(Can::ManageRoles) {
        return Err(AppError::Forbidden("Only an admin can change another admin."));
    }
    Ok(())
}
