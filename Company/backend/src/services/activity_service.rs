use sqlx::PgPool;

use crate::{
    core::{
        access::{Can, CurrentUser},
        error::AppResult,
        validate::like_pattern,
    },
    models::{ActivityPage, ActivityQuery, ActivityStats, ActivityStatsQuery},
};

pub async fn page(pool: &PgPool, user: &CurrentUser, query: ActivityQuery) -> AppResult<ActivityPage> {
    user.require(Can::ViewActivity)?;
    let page = query.page.unwrap_or(1).clamp(1, 1_000_000);
    let per_page = query.per_page.unwrap_or(25).clamp(1, 100);
    let scope = user.scope(query.company_id);
    let text = query.q.filter(|q| !q.trim().is_empty()).map(|q| like_pattern(&q));

    let filter = "WHERE ($1::uuid IS NULL OR a.company_id = $1)
          AND ($2::text IS NULL OR a.action = $2)
          AND ($3::text IS NULL OR a.entity = $3)
          AND ($4::text IS NULL OR a.summary ILIKE $4 OR a.actor_name ILIKE $4)";
    let total: i64 = sqlx::query_scalar(&format!("SELECT count(*) FROM activity_logs a {filter}"))
        .bind(scope)
        .bind(&query.action)
        .bind(&query.entity)
        .bind(&text)
        .fetch_one(pool)
        .await?;
    let items = sqlx::query_as(&format!(
        "SELECT a.id, a.actor_id, a.actor_name, a.action, a.entity, a.entity_id, a.summary,
                a.created_at, c.name AS company_name
         FROM activity_logs a LEFT JOIN companies c ON c.id = a.company_id
         {filter} ORDER BY a.created_at DESC, a.id DESC LIMIT $5 OFFSET $6"
    ))
    .bind(scope)
    .bind(&query.action)
    .bind(&query.entity)
    .bind(&text)
    .bind(per_page)
    .bind((page - 1) * per_page)
    .fetch_all(pool)
    .await?;
    Ok(ActivityPage {
        items,
        total,
        page,
        per_page,
    })
}

pub async fn stats(pool: &PgPool, user: &CurrentUser, query: ActivityStatsQuery) -> AppResult<ActivityStats> {
    user.require(Can::ViewActivity)?;
    let days = query.days.unwrap_or(30).clamp(1, 365);
    let offset = query.tz_offset.unwrap_or(0).clamp(-14 * 60, 14 * 60);
    let scope = user.scope(query.company_id);

    // `log` holds this period's rows with the reader's local time.
    let log = "WITH clock AS (SELECT (now() AT TIME ZONE 'UTC') + make_interval(mins => $3) AS now),
         log AS (
            SELECT a.*, (a.created_at AT TIME ZONE 'UTC') + make_interval(mins => $3) AS local
            FROM activity_logs a WHERE ($1::uuid IS NULL OR a.company_id = $1)
         ),
         recent AS (SELECT log.* FROM log, clock WHERE local::date > clock.now::date - $2)";

    let totals = format!(
        "{log} SELECT (SELECT count(*) FROM recent),
                (SELECT count(*) FROM log, clock
                 WHERE local::date > clock.now::date - 2 * $2 AND local::date <= clock.now::date - $2),
                (SELECT count(DISTINCT actor_id) FROM recent),
                (SELECT count(*) FROM recent WHERE action = 'sign_in'),
                (SELECT count(*) FROM recent WHERE action = 'delete')"
    );
    let by_day = format!(
        "{log} SELECT day::date AS day,
                count(recent.id) FILTER (WHERE action = 'create') AS created,
                count(recent.id) FILTER (WHERE action = 'update') AS updated,
                count(recent.id) FILTER (WHERE action = 'delete') AS deleted,
                count(recent.id) FILTER (WHERE action = 'sign_in') AS signed_in
         FROM clock
         CROSS JOIN LATERAL generate_series(clock.now::date - ($2 - 1), clock.now::date, interval '1 day') AS day
         LEFT JOIN recent ON recent.local::date = day::date
         GROUP BY day ORDER BY day"
    );
    let by_entity = format!(
        "{log} SELECT entity AS name, count(*) AS count FROM recent GROUP BY entity ORDER BY count DESC, name"
    );
    let by_actor = format!(
        "{log} SELECT max(actor_name) AS name, count(*) AS count FROM recent
         GROUP BY COALESCE(actor_id::text, actor_name) ORDER BY count DESC, name LIMIT 8"
    );
    let by_hour = format!(
        "{log} SELECT extract(isodow FROM local)::int AS weekday, extract(hour FROM local)::int AS hour, count(*) AS count
         FROM recent GROUP BY 1, 2 ORDER BY 1, 2"
    );

    macro_rules! bound {
        ($sql:expr) => {
            sqlx::query_as(&$sql).bind(scope).bind(days).bind(offset)
        };
    }
    let totals: (i64, i64, i64, i64, i64) = bound!(totals).fetch_one(pool).await?;
    Ok(ActivityStats {
        total: totals.0,
        previous_total: totals.1,
        active_people: totals.2,
        sign_ins: totals.3,
        deletions: totals.4,
        by_day: bound!(by_day).fetch_all(pool).await?,
        by_entity: bound!(by_entity).fetch_all(pool).await?,
        by_actor: bound!(by_actor).fetch_all(pool).await?,
        by_hour: bound!(by_hour).fetch_all(pool).await?,
    })
}
