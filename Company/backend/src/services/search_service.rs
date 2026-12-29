use sqlx::PgPool;

use crate::{
    core::{
        access::{Can, CurrentUser},
        error::AppResult,
        validate::like_pattern,
    },
    models::{SearchHit, SearchQuery},
};

/// Up to five matches of each kind.
pub async fn search(pool: &PgPool, user: &CurrentUser, query: SearchQuery) -> AppResult<Vec<SearchHit>> {
    if query.q.trim().is_empty() {
        return Ok(Vec::new());
    }
    Ok(sqlx::query_as(
        "(SELECT 'employee' AS kind, e.id, e.firstname || ' ' || e.lastname AS title, d.name AS detail
          FROM employees e JOIN departments d ON d.id = e.department_id
          WHERE ($1::uuid IS NULL OR e.company_id = $1)
            AND (e.firstname || ' ' || e.lastname ILIKE $2 OR e.username ILIKE $2 OR e.email ILIKE $2)
          ORDER BY title LIMIT 5)
         UNION ALL
         (SELECT 'task', t.id, t.title, e.firstname || ' ' || e.lastname
          FROM tasks t JOIN employees e ON e.id = t.assigned_to
          WHERE ($1::uuid IS NULL OR e.company_id = $1) AND t.title ILIKE $2
            AND $5 AND ($3 OR t.assigned_to = $4 OR t.assigned_by = $4)
          ORDER BY t.created_at DESC LIMIT 5)
         UNION ALL
         (SELECT 'department', d.id, d.name, b.name
          FROM departments d JOIN buildings b ON b.id = d.building_id
          WHERE ($1::uuid IS NULL OR b.company_id = $1) AND d.name ILIKE $2 ORDER BY d.name LIMIT 5)
         UNION ALL
         (SELECT 'building', b.id, b.name, b.address
          FROM buildings b
          WHERE ($1::uuid IS NULL OR b.company_id = $1) AND (b.name ILIKE $2 OR b.address ILIKE $2)
          ORDER BY b.name LIMIT 5)",
    )
    .bind(user.scope(query.company_id))
    .bind(like_pattern(&query.q))
    .bind(user.can(Can::AssignTasks))
    .bind(user.id)
    .bind(user.can(Can::ReadTasks))
    .fetch_all(pool)
    .await?)
}
