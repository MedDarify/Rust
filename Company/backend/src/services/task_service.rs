use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{Can, CurrentUser},
        audit::{self, Event},
        error::{AppError, AppResult},
        validate,
    },
    models::{CreateTask, Employee, Task, TaskFilter, TaskPriority, TaskStatus, UpdateTask},
    services::{employee_service, notification_service},
};

const SELECT: &str = "SELECT t.*, e.company_id, e.department_id, d.name AS department_name,
        e.firstname || ' ' || e.lastname AS assigned_to_name,
        g.firstname || ' ' || g.lastname AS assigned_by_name
     FROM tasks t
     JOIN employees e ON e.id = t.assigned_to
     JOIN employees g ON g.id = t.assigned_by
     JOIN departments d ON d.id = e.department_id";

/// People who can't assign work only see tasks they gave or received.
pub async fn list(pool: &PgPool, user: &CurrentUser, filter: TaskFilter) -> AppResult<Vec<Task>> {
    user.require(Can::ReadTasks)?;
    Ok(sqlx::query_as(&format!(
        "{SELECT} WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2 OR t.assigned_to = $3 OR t.assigned_by = $3)
           AND ($4::uuid IS NULL OR t.assigned_to = $4)
           AND ($5::uuid IS NULL OR e.department_id = $5)
         ORDER BY t.created_at DESC"
    ))
    .bind(user.scope(filter.company_id))
    .bind(user.can(Can::AssignTasks))
    .bind(user.id)
    .bind(filter.assigned_to)
    .bind(filter.department_id)
    .fetch_all(pool)
    .await?)
}

pub async fn get_by_id(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<Task> {
    user.require(Can::ReadTasks)?;
    let task: Task = sqlx::query_as(&format!("{SELECT} WHERE t.id = $1"))
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound("Task"))?;
    user.require_company(task.company_id, "Task")?;
    let involved = task.assigned_to == user.id || task.assigned_by == user.id;
    if !involved && !user.can(Can::AssignTasks) {
        return Err(AppError::NotFound("Task"));
    }
    Ok(task)
}

pub async fn create(pool: &PgPool, user: &CurrentUser, payload: CreateTask) -> AppResult<Task> {
    user.require(Can::AssignTasks)?;
    let title = validate::required("Title", &payload.title, 200)?;
    let description = validate::limited("Description", &payload.description.unwrap_or_default(), 4000)?;
    let assignee = assignable(pool, user, payload.assigned_to).await?;
    let status = payload.status.unwrap_or(TaskStatus::Todo);

    let mut tx = pool.begin().await?;
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO tasks (title, description, status, priority, due_date, assigned_by, assigned_to, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $3 = 'DONE'::task_status THEN now() END)
         RETURNING id",
    )
    .bind(&title)
    .bind(description)
    .bind(status)
    .bind(payload.priority.unwrap_or(TaskPriority::Medium))
    .bind(payload.due_date)
    .bind(user.id)
    .bind(assignee.id)
    .fetch_one(&mut *tx)
    .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(assignee.company_id),
        action: "create",
        entity: "task",
        entity_id: Some(id),
        summary: format!("Gave \"{title}\" to {} {}", assignee.firstname, assignee.lastname),
    })
    .await?;
    if assignee.id != user.id {
        notification_service::send(
            &mut *tx,
            assignee.id,
            "task",
            &format!("{} gave you a task", user.name),
            &title,
            &format!("/dashboard/tasks?task={id}"),
        )
        .await?;
    }
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn update(pool: &PgPool, user: &CurrentUser, id: Uuid, payload: UpdateTask) -> AppResult<Task> {
    let current = get_by_id(pool, user, id).await?;
    let may_edit = current.assigned_by == user.id || user.can(Can::AssignTasks);
    if !may_edit && !payload.only_status() {
        return Err(AppError::Forbidden("You can only change the status of tasks given to you."));
    }

    let title = validate::required("Title", payload.title.as_deref().unwrap_or(&current.title), 200)?;
    let description = validate::limited(
        "Description",
        payload.description.as_deref().unwrap_or(&current.description),
        4000,
    )?;
    let status = payload.status.unwrap_or(current.status);
    let assigned_to = payload.assigned_to.unwrap_or(current.assigned_to);
    let reassigned = assigned_to != current.assigned_to;
    if reassigned {
        user.require(Can::AssignTasks)?;
        if assignable(pool, user, assigned_to).await?.company_id != current.company_id {
            return Err(AppError::bad("Tasks can't move to another company."));
        }
    }

    let mut tx = pool.begin().await?;
    sqlx::query(
        "UPDATE tasks SET title = $2, description = $3, status = $4, priority = $5, due_date = $6,
                assigned_to = $7, updated_at = now(),
                completed_at = CASE WHEN $4 = 'DONE'::task_status THEN COALESCE(completed_at, now()) END
         WHERE id = $1",
    )
    .bind(id)
    .bind(&title)
    .bind(description)
    .bind(status)
    .bind(payload.priority.unwrap_or(current.priority))
    .bind(payload.due_date.unwrap_or(current.due_date))
    .bind(assigned_to)
    .execute(&mut *tx)
    .await?;
    let moved = status != current.status;
    let summary = if moved {
        format!("Moved \"{title}\" to {}", status.label())
    } else {
        format!("Updated \"{title}\"")
    };
    audit::record(&mut *tx, user, Event {
        company_id: Some(current.company_id),
        action: "update",
        entity: "task",
        entity_id: Some(id),
        summary,
    })
    .await?;
    let link = format!("/dashboard/tasks?task={id}");
    if reassigned && assigned_to != user.id {
        notification_service::send(
            &mut *tx,
            assigned_to,
            "task",
            &format!("{} gave you a task", user.name),
            &title,
            &link,
        )
        .await?;
    }
    if moved && status == TaskStatus::Done && current.assigned_by != user.id {
        notification_service::send(
            &mut *tx,
            current.assigned_by,
            "task_done",
            &format!("{} finished a task", user.name),
            &title,
            &link,
        )
        .await?;
    }
    tx.commit().await?;

    // Reading it back through `get_by_id` would fail if the editor just gave it away.
    Ok(sqlx::query_as(&format!("{SELECT} WHERE t.id = $1"))
        .bind(id)
        .fetch_one(pool)
        .await?)
}

pub async fn delete(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<()> {
    let task = get_by_id(pool, user, id).await?;
    if task.assigned_by != user.id {
        user.require(Can::AssignTasks)?;
    }
    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM tasks WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(task.company_id),
        action: "delete",
        entity: "task",
        entity_id: Some(id),
        summary: format!("Deleted \"{}\"", task.title),
    })
    .await?;
    tx.commit().await?;
    Ok(())
}

async fn assignable(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<Employee> {
    let employee = employee_service::get_by_id(pool, user, id).await?;
    if !employee.is_active {
        return Err(AppError::bad(format!(
            "{} {} is deactivated and can't take tasks.",
            employee.firstname, employee.lastname
        )));
    }
    Ok(employee)
}
