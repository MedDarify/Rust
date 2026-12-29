use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{Can, CurrentUser},
        audit::{self, Event},
        error::{AppError, AppResult},
        validate,
    },
    models::{CreateLeave, LeaveRequest, LeaveStatus},
    services::notification_service,
};

/// `$1` = the reader, `$2` = may approve, `$3` = approves for the whole company,
/// `$4` = the reader's department.
const SELECT: &str = "SELECT l.id, l.employee_id, l.kind, l.status, l.start_date, l.end_date, l.reason,
        l.decided_at, l.created_at, e.company_id, e.department_id,
        e.firstname || ' ' || e.lastname AS employee_name, d.name AS department_name,
        x.firstname || ' ' || x.lastname AS decided_by_name,
        ($2 AND l.status = 'PENDING' AND l.employee_id <> $1 AND ($3 OR e.department_id = $4)) AS can_decide
     FROM leave_requests l
     JOIN employees e ON e.id = l.employee_id
     JOIN departments d ON d.id = e.department_id
     LEFT JOIN employees x ON x.id = l.decided_by";

/// Your own requests, plus those you may decide on: the whole company for
/// people managers, your department for team leads.
pub async fn list(pool: &PgPool, user: &CurrentUser, company_id: Option<Uuid>) -> AppResult<Vec<LeaveRequest>> {
    Ok(sqlx::query_as(&format!(
        "{SELECT} WHERE ($5::uuid IS NULL OR e.company_id = $5)
           AND (l.employee_id = $1 OR ($2 AND ($3 OR e.department_id = $4)))
         ORDER BY (l.status = 'PENDING') DESC, l.start_date DESC"
    ))
    .bind(user.id)
    .bind(user.can(Can::ApproveLeave))
    .bind(user.can(Can::ManagePeople))
    .bind(user.department_id)
    .bind(user.scope(company_id))
    .fetch_all(pool)
    .await?)
}

async fn get_by_id(pool: &PgPool, user: &CurrentUser, id: Uuid) -> AppResult<LeaveRequest> {
    let request: LeaveRequest = sqlx::query_as(&format!("{SELECT} WHERE l.id = $5"))
        .bind(user.id)
        .bind(user.can(Can::ApproveLeave))
        .bind(user.can(Can::ManagePeople))
        .bind(user.department_id)
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound("Request"))?;
    user.require_company(request.company_id, "Request")?;
    Ok(request)
}

pub async fn create(pool: &PgPool, user: &CurrentUser, payload: CreateLeave) -> AppResult<LeaveRequest> {
    if payload.end_date < payload.start_date {
        return Err(AppError::bad("The last day can't be before the first day."));
    }
    if (payload.end_date - payload.start_date).num_days() > 365 {
        return Err(AppError::bad("A request can cover at most one year."));
    }
    let reason = validate::limited("Reason", &payload.reason.unwrap_or_default(), 1000)?;

    let mut tx = pool.begin().await?;
    // One request at a time per person, so two overlapping ones can't slip in together.
    sqlx::query("SELECT id FROM employees WHERE id = $1 FOR UPDATE")
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    let overlaps: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM leave_requests WHERE employee_id = $1
           AND status IN ('PENDING', 'APPROVED') AND start_date <= $3 AND end_date >= $2)",
    )
    .bind(user.id)
    .bind(payload.start_date)
    .bind(payload.end_date)
    .fetch_one(&mut *tx)
    .await?;
    if overlaps {
        return Err(AppError::Conflict("You already have time off booked on some of these days.".into()));
    }
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO leave_requests (employee_id, kind, start_date, end_date, reason)
         VALUES ($1, $2, $3, $4, $5) RETURNING id",
    )
    .bind(user.id)
    .bind(payload.kind)
    .bind(payload.start_date)
    .bind(payload.end_date)
    .bind(reason)
    .fetch_one(&mut *tx)
    .await?;
    audit::record(&mut *tx, user, Event {
        company_id: Some(user.company_id),
        action: "create",
        entity: "leave",
        entity_id: Some(id),
        summary: format!("Asked for time off from {} to {}", payload.start_date, payload.end_date),
    })
    .await?;
    tx.commit().await?;
    get_by_id(pool, user, id).await
}

pub async fn decide(pool: &PgPool, user: &CurrentUser, id: Uuid, status: LeaveStatus) -> AppResult<LeaveRequest> {
    let request = get_by_id(pool, user, id).await?;
    let word = match status {
        LeaveStatus::Cancelled if request.employee_id == user.id => "Cancelled",
        LeaveStatus::Approved | LeaveStatus::Rejected if request.can_decide => {
            if status == LeaveStatus::Approved {
                "Approved"
            } else {
                "Rejected"
            }
        }
        _ if request.status != LeaveStatus::Pending => {
            return Err(AppError::Conflict("This request was already decided.".into()));
        }
        _ => return Err(AppError::Forbidden("You can't decide on this request.")),
    };

    let mut tx = pool.begin().await?;
    // The status check guards against two people deciding at the same moment.
    let changed = sqlx::query(
        "UPDATE leave_requests SET status = $2, decided_by = $3, decided_at = now()
         WHERE id = $1 AND (status = 'PENDING'
             OR ($2 = 'CANCELLED'::leave_status AND status = 'APPROVED' AND start_date > current_date))",
    )
    .bind(id)
    .bind(status)
    .bind(user.id)
    .execute(&mut *tx)
    .await?;
    if changed.rows_affected() == 0 {
        return Err(AppError::Conflict("This request was already decided.".into()));
    }
    audit::record(&mut *tx, user, Event {
        company_id: Some(request.company_id),
        action: "update",
        entity: "leave",
        entity_id: Some(id),
        summary: format!("{word} time off for {}", request.employee_name),
    })
    .await?;
    if request.employee_id != user.id {
        notification_service::send(
            &mut *tx,
            request.employee_id,
            "leave",
            &format!("Your time off was {}", word.to_lowercase()),
            &format!("{} to {}", request.start_date, request.end_date),
            "/dashboard/time-off",
        )
        .await?;
    }
    tx.commit().await?;
    get_by_id(pool, user, id).await
}
