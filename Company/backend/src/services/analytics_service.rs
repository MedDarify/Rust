use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    core::{
        access::{Can, CurrentUser},
        error::AppResult,
    },
    models::{AnalyticsQuery, Overview, Payroll, PeopleAnalytics, TaskAnalytics, WeekPoint},
};

const MONTHS: i32 = 12;

/// Any signed-in person sees the overview; the detailed pages need more.
pub async fn overview(pool: &PgPool, user: &CurrentUser, query: AnalyticsQuery) -> AppResult<Overview> {
    let scope = user.scope(query.company_id);
    let totals = sqlx::query_as(
        "WITH people AS (SELECT * FROM employees WHERE $1::uuid IS NULL OR company_id = $1),
              work AS (SELECT t.* FROM tasks t JOIN people p ON p.id = t.assigned_to)
         SELECT (SELECT count(*) FROM buildings b WHERE $1::uuid IS NULL OR b.company_id = $1) AS buildings,
                (SELECT count(*) FROM departments d JOIN buildings b ON b.id = d.building_id
                 WHERE $1::uuid IS NULL OR b.company_id = $1) AS departments,
                (SELECT count(*) FROM people WHERE is_active) AS employees,
                (SELECT count(*) FROM work) AS tasks,
                (SELECT count(*) FROM work WHERE status <> 'DONE') AS open_tasks,
                (SELECT count(*) FROM work WHERE status <> 'DONE' AND due_date < current_date) AS overdue_tasks,
                (SELECT count(*) FROM work WHERE status = 'DONE') AS done_tasks,
                (SELECT count(*) FROM work WHERE completed_at > now() - interval '7 days') AS completed_this_week,
                (SELECT count(*) FROM work WHERE completed_at > now() - interval '14 days'
                    AND completed_at <= now() - interval '7 days') AS completed_last_week,
                (SELECT count(*) FROM leave_requests l JOIN people p ON p.id = l.employee_id
                 WHERE l.status = 'PENDING') AS pending_leave,
                (SELECT count(DISTINCT l.employee_id) FROM leave_requests l JOIN people p ON p.id = l.employee_id
                 WHERE l.status = 'APPROVED' AND current_date BETWEEN l.start_date AND l.end_date) AS away_today",
    )
    .bind(scope)
    .fetch_one(pool)
    .await?;
    let floors = sqlx::query_as(
        "SELECT d.id AS department_id, d.name AS department_name, b.id AS building_id, b.name AS building_name,
                (SELECT count(*) FROM employees e WHERE e.department_id = d.id AND e.is_active) AS people,
                count(t.id) FILTER (WHERE t.status = 'TODO') AS todo,
                count(t.id) FILTER (WHERE t.status = 'IN_PROGRESS') AS in_progress,
                count(t.id) FILTER (WHERE t.status = 'DONE') AS done,
                count(t.id) FILTER (WHERE t.status = 'TODO' AND t.due_date < current_date) AS overdue_todo,
                count(t.id) FILTER (WHERE t.status = 'IN_PROGRESS' AND t.due_date < current_date) AS overdue_in_progress
         FROM departments d
         JOIN buildings b ON b.id = d.building_id
         LEFT JOIN employees e ON e.department_id = d.id
         LEFT JOIN tasks t ON t.assigned_to = e.id
         WHERE $1::uuid IS NULL OR b.company_id = $1
         GROUP BY d.id, b.id ORDER BY b.created_at, b.name, d.name",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    Ok(Overview {
        totals,
        weeks: weeks(pool, scope, query.weeks).await?,
        floors,
    })
}

async fn weeks(pool: &PgPool, scope: Option<Uuid>, weeks: Option<i32>) -> AppResult<Vec<WeekPoint>> {
    Ok(sqlx::query_as(
        "WITH work AS (
            SELECT t.* FROM tasks t JOIN employees e ON e.id = t.assigned_to
            WHERE $1::uuid IS NULL OR e.company_id = $1
         )
         SELECT week::date AS week,
                (SELECT count(*) FROM work WHERE created_at >= week AND created_at < week + interval '7 days') AS opened,
                (SELECT count(*) FROM work WHERE completed_at >= week AND completed_at < week + interval '7 days') AS completed,
                (SELECT avg(extract(epoch FROM completed_at - created_at) / 86400)::float8 FROM work
                 WHERE completed_at >= week AND completed_at < week + interval '7 days') AS cycle_days
         FROM generate_series(date_trunc('week', now()) - make_interval(weeks => $2 - 1),
                              date_trunc('week', now()), interval '7 days') AS week
         ORDER BY week",
    )
    .bind(scope)
    .bind(weeks.unwrap_or(12).clamp(4, 52))
    .fetch_all(pool)
    .await?)
}

pub async fn tasks(pool: &PgPool, user: &CurrentUser, query: AnalyticsQuery) -> AppResult<TaskAnalytics> {
    user.require(Can::ViewAnalytics)?;
    let scope = user.scope(query.company_id);
    let by_status = sqlx::query_as(
        "SELECT s::text AS name, count(e.id) AS count
         FROM unnest(enum_range(NULL::task_status)) AS s
         LEFT JOIN tasks t ON t.status = s
         LEFT JOIN employees e ON e.id = t.assigned_to AND ($1::uuid IS NULL OR e.company_id = $1)
         GROUP BY s ORDER BY s",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    let open_by_priority = sqlx::query_as(
        "SELECT p::text AS name, count(e.id) AS count
         FROM unnest(enum_range(NULL::task_priority)) AS p
         LEFT JOIN tasks t ON t.priority = p AND t.status <> 'DONE'
         LEFT JOIN employees e ON e.id = t.assigned_to AND ($1::uuid IS NULL OR e.company_id = $1)
         GROUP BY p ORDER BY p DESC",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    let workload = sqlx::query_as(
        "SELECT e.id AS employee_id, e.firstname || ' ' || e.lastname AS name,
                count(*) FILTER (WHERE t.status = 'TODO') AS todo,
                count(*) FILTER (WHERE t.status = 'IN_PROGRESS') AS in_progress,
                count(*) FILTER (WHERE t.due_date < current_date) AS overdue
         FROM employees e JOIN tasks t ON t.assigned_to = e.id AND t.status <> 'DONE'
         WHERE $1::uuid IS NULL OR e.company_id = $1
         GROUP BY e.id ORDER BY count(*) DESC, name LIMIT 10",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    Ok(TaskAnalytics {
        weeks: weeks(pool, scope, query.weeks).await?,
        by_status,
        open_by_priority,
        workload,
    })
}

pub async fn people(pool: &PgPool, user: &CurrentUser, query: AnalyticsQuery) -> AppResult<PeopleAnalytics> {
    user.require(Can::ViewAnalytics)?;
    let scope = user.scope(query.company_id);
    let by_department = sqlx::query_as(
        "SELECT d.name, count(e.id) AS count FROM departments d
         JOIN buildings b ON b.id = d.building_id
         LEFT JOIN employees e ON e.department_id = d.id AND e.is_active
         WHERE $1::uuid IS NULL OR b.company_id = $1
         GROUP BY d.id ORDER BY count DESC, d.name",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    let by_role = sqlx::query_as(
        "SELECT r.name, count(*) AS count FROM employee_roles er
         JOIN roles r ON r.id = er.role_id JOIN employees e ON e.id = er.employee_id
         WHERE e.is_active AND ($1::uuid IS NULL OR e.company_id = $1)
         GROUP BY r.name ORDER BY count DESC, r.name",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    let by_age = sqlx::query_as(
        "SELECT band.name, count(e.id) AS count
         FROM (VALUES (1, 'Under 25', 0, 24), (2, '25–34', 25, 34), (3, '35–44', 35, 44),
                      (4, '45–54', 45, 54), (5, '55 and over', 55, 200)) AS band(position, name, low, high)
         LEFT JOIN employees e ON e.age BETWEEN band.low AND band.high AND e.is_active
              AND ($1::uuid IS NULL OR e.company_id = $1)
         GROUP BY band.position, band.name ORDER BY band.position",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    let headcount = sqlx::query_as(
        "SELECT month::date AS month,
                (SELECT count(*) FROM employees e WHERE ($1::uuid IS NULL OR e.company_id = $1)
                    AND e.created_at >= month AND e.created_at < month + interval '1 month') AS joined,
                (SELECT count(*) FROM employees e WHERE ($1::uuid IS NULL OR e.company_id = $1)
                    AND e.created_at < month + interval '1 month') AS headcount
         FROM generate_series(date_trunc('month', now()) - make_interval(months => $2 - 1),
                              date_trunc('month', now()), interval '1 month') AS month
         ORDER BY month",
    )
    .bind(scope)
    .bind(MONTHS)
    .fetch_all(pool)
    .await?;
    // Counts each approved day in the month it falls in.
    let leave_days = sqlx::query_as(
        "WITH months AS (
            SELECT generate_series(date_trunc('month', now()) - make_interval(months => $2 - 1),
                                   date_trunc('month', now()), interval '1 month')::date AS month
         ),
         away AS (
            SELECT l.kind, generate_series(l.start_date, l.end_date, interval '1 day')::date AS day
            FROM leave_requests l JOIN employees e ON e.id = l.employee_id
            WHERE l.status = 'APPROVED' AND ($1::uuid IS NULL OR e.company_id = $1)
         )
         SELECT m.month,
                count(away.day) FILTER (WHERE away.kind = 'VACATION') AS vacation,
                count(away.day) FILTER (WHERE away.kind = 'SICK') AS sick,
                count(away.day) FILTER (WHERE away.kind = 'PERSONAL') AS personal
         FROM months m LEFT JOIN away ON date_trunc('month', away.day)::date = m.month
         GROUP BY m.month ORDER BY m.month",
    )
    .bind(scope)
    .bind(MONTHS)
    .fetch_all(pool)
    .await?;
    Ok(PeopleAnalytics {
        by_department,
        by_role,
        by_age,
        headcount,
        leave_days,
    })
}

pub async fn payroll(pool: &PgPool, user: &CurrentUser, query: AnalyticsQuery) -> AppResult<Payroll> {
    user.require(Can::ManageSalaries)?;
    let scope = user.scope(query.company_id);
    // People without a salary yet would drag every average to zero.
    let totals = sqlx::query_as(
        "SELECT count(*) FILTER (WHERE salary > 0) AS people,
                COALESCE(sum(salary), 0)::float8 AS total,
                COALESCE(avg(salary) FILTER (WHERE salary > 0), 0)::float8 AS average,
                COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY salary) FILTER (WHERE salary > 0), 0)::float8 AS median,
                count(*) FILTER (WHERE salary = 0) AS unset
         FROM employees WHERE is_active AND ($1::uuid IS NULL OR company_id = $1)",
    )
    .bind(scope)
    .fetch_one(pool)
    .await?;
    let by_department = sqlx::query_as(
        "SELECT d.id AS department_id, d.name AS department_name, count(e.id) AS people,
                sum(e.salary)::float8 AS total, avg(e.salary)::float8 AS average
         FROM departments d JOIN employees e ON e.department_id = d.id AND e.is_active AND e.salary > 0
         WHERE $1::uuid IS NULL OR e.company_id = $1
         GROUP BY d.id ORDER BY total DESC",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    let bands = sqlx::query_as(
        "SELECT band.name, count(e.id) AS count
         FROM (VALUES (1, 'Under 10K', 0.01, 10000), (2, '10K–20K', 10000, 20000), (3, '20K–30K', 20000, 30000),
                      (4, '30K–40K', 30000, 40000), (5, '40K and over', 40000, 1e12)) AS band(position, name, low, high)
         LEFT JOIN employees e ON e.salary >= band.low AND e.salary < band.high AND e.is_active
              AND ($1::uuid IS NULL OR e.company_id = $1)
         GROUP BY band.position, band.name ORDER BY band.position",
    )
    .bind(scope)
    .fetch_all(pool)
    .await?;
    Ok(Payroll {
        totals,
        by_department,
        bands,
    })
}
