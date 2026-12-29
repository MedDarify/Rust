//! Everything on the home page, in one request.
use super::decisions::{dress, waiting};
use crate::auth::Ctx;
use crate::core::{forecast, money::change};
use crate::db::{number, row, rows};
use crate::error::{self, Api};
use crate::state::App;
use axum::routing::get;
use axum::{Json, Router};
use sea_orm::FromQueryResult;
use serde::Serialize;
use serde_json::{Value, json};

pub fn routes() -> Router<App> {
    Router::new().route("/home", get(home))
}

/// What one agent task would take a person, on average. Shown next to the number.
const MINUTES_PER_TASK: i64 = 3;

#[derive(FromQueryResult, Serialize)]
pub struct Funnel {
    pub sessions: i64,
    pub views: i64,
    pub carts: i64,
    pub checkouts: i64,
    pub orders: i64,
}

async fn home(ctx: Ctx) -> Api<Value> {
    #[derive(FromQueryResult)]
    struct Week {
        n: i64,
        n0: i64,
        revenue: i64,
        revenue0: i64,
        today: i64,
    }
    #[derive(FromQueryResult, Serialize)]
    struct Hour {
        /// 0 is the hour that is running now, 23 is the oldest.
        ago: i32,
        cents: i64,
        before_cents: i64,
    }
    #[derive(FromQueryResult, Serialize)]
    struct Work {
        agent: String,
        ago: i32,
        n: i64,
        asked: i64,
    }
    #[derive(FromQueryResult, Serialize)]
    struct Reason {
        reason: String,
        n: i64,
        cents: i64,
    }
    #[derive(FromQueryResult)]
    struct Signed {
        done: i64,
        alone: i64,
    }
    #[derive(FromQueryResult)]
    struct Day {
        cents: i64,
    }
    let id = ctx.store.id;
    let db = &ctx.db;
    let v = || vec![id.into()];
    let (week, hours, work, reasons, funnel, signed, days, handled, slips) = tokio::try_join!(
        row::<Week>(db, "SELECT count(*) FILTER (WHERE age < interval '7 days') AS n, count(*) FILTER (WHERE age >= interval '7 days') AS n0,
                coalesce(sum(net) FILTER (WHERE age < interval '7 days'), 0)::bigint AS revenue, coalesce(sum(net) FILTER (WHERE age >= interval '7 days'), 0)::bigint AS revenue0,
                coalesce(sum(net) FILTER (WHERE age < interval '24 hours'), 0)::bigint AS today
             FROM (SELECT now() - placed_at AS age, total_cents - refunded_cents AS net FROM orders WHERE store_id = $1 AND status <> 'cancelled' AND placed_at > now() - interval '14 days') t", v()),
        rows::<Hour>(db, "SELECT h AS ago, coalesce(sum(o.total_cents) FILTER (WHERE o.placed_at > date_trunc('hour', now()) - interval '23 hours'), 0)::bigint AS cents,
                coalesce(sum(o.total_cents) FILTER (WHERE o.placed_at <= date_trunc('hour', now()) - interval '23 hours'), 0)::bigint AS before_cents
             FROM generate_series(0, 23) h LEFT JOIN orders o ON o.store_id = $1 AND o.status <> 'cancelled'
                AND date_trunc('hour', o.placed_at) IN (date_trunc('hour', now()) - h * interval '1 hour', date_trunc('hour', now()) - (h + 24) * interval '1 hour')
             GROUP BY h ORDER BY h DESC", v()),
        rows::<Work>(db, "SELECT actor AS agent, (extract(epoch FROM date_trunc('hour', now()) - date_trunc('hour', created_at)) / 3600)::int AS ago, count(*) AS n, count(*) FILTER (WHERE action = 'asked') AS asked
             FROM activities WHERE store_id = $1 AND actor_kind = 'agent' AND created_at > date_trunc('hour', now()) - interval '23 hours' GROUP BY 1, 2", v()),
        rows::<Reason>(db, "SELECT reason, count(*) AS n, sum(amount_cents)::bigint AS cents FROM refund_requests WHERE store_id = $1 AND status <> 'declined' AND created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC", v()),
        row::<Funnel>(db, "SELECT coalesce(sum(sessions), 0)::bigint AS sessions, coalesce(sum(views), 0)::bigint AS views, coalesce(sum(carts), 0)::bigint AS carts, coalesce(sum(checkouts), 0)::bigint AS checkouts,
                (SELECT count(*) FROM orders WHERE store_id = $1 AND status <> 'cancelled' AND placed_at::date > now()::date - 7) AS orders
             FROM traffic WHERE store_id = $1 AND day > now()::date - 7", v()),
        row::<Signed>(db, "SELECT count(*) AS done, count(*) FILTER (WHERE status = 'auto_approved') AS alone FROM decisions WHERE store_id = $1 AND decided_at > now() - interval '7 days'", v()),
        rows::<Day>(db, "SELECT coalesce(sum(o.total_cents - o.refunded_cents), 0)::bigint AS cents FROM generate_series(0, 27) d LEFT JOIN orders o ON o.store_id = $1 AND o.status <> 'cancelled'
                AND o.placed_at <= now() - d * interval '1 day' AND o.placed_at > now() - (d + 1) * interval '1 day' GROUP BY d ORDER BY d DESC", v()),
        number(db, "SELECT count(*) AS n FROM activities WHERE store_id = $1 AND actor_kind = 'agent' AND created_at > now() - interval '7 days'", v()),
        waiting(db, id),
    )?;
    let week = week.ok_or_else(|| error::missing("store"))?;
    let signed = signed.unwrap_or(Signed { done: 0, alone: 0 });
    let daily: Vec<i64> = days.iter().map(|d| d.cents).collect();
    let (next, low, high) = forecast::revenue(&daily, 7);
    let revenue_change = change(week.revenue, week.revenue0);
    let waiting_n = slips.len();
    let urgent = slips.iter().filter(|s| s.urgent).count();
    // The most pressing ones, but no more than two of the same agent.
    let mut per_agent = std::collections::HashMap::<String, u8>::new();
    let top: Vec<_> = slips
        .into_iter()
        .filter(|s| {
            let n = per_agent.entry(s.agent.clone()).or_default();
            *n += 1;
            *n <= 2
        })
        .take(5)
        .collect();
    let funnel = funnel.unwrap_or(Funnel { sessions: 0, views: 0, carts: 0, checkouts: 0, orders: 0 });
    Ok(Json(json!({
        "briefing": {
            "headline": headline(revenue_change, waiting_n, urgent, week.n),
            "revenue_cents": week.revenue, "revenue_change": revenue_change, "today_cents": week.today, "goal_cents": ctx.store.goal_cents,
            "forecast": { "cents": next, "low_cents": low, "high_cents": high },
            "handled": handled, "minutes_saved": handled * MINUTES_PER_TASK, "minutes_per_task": MINUTES_PER_TASK,
            "alone_percent": if signed.done > 0 { Some(signed.alone * 100 / signed.done) } else { None },
        },
        "slips": dress(db, top).await?, "waiting": waiting_n, "urgent": urgent,
        "orders": week.n, "orders_change": change(week.n, week.n0),
        "average_cents": if week.n > 0 { week.revenue / week.n } else { 0 },
        "conversion": if funnel.sessions > 0 { Some(funnel.orders as f64 * 100.0 / funnel.sessions as f64) } else { None },
        "revenue_daily": daily, "hours": hours, "work": work, "reasons": reasons, "funnel": funnel,
    })))
}

/// One plain sentence on how things stand.
fn headline(change: Option<f64>, waiting: usize, urgent: usize, orders: i64) -> String {
    let first = match change {
        _ if orders == 0 => "No orders yet this week.".into(),
        Some(c) if c >= 1.0 => format!("Sales are {c:.0}% up on last week."),
        Some(c) if c <= -1.0 => format!("Sales are {:.0}% down on last week.", -c),
        _ => "Sales are level with last week.".to_string(),
    };
    let second = match (waiting, urgent) {
        (0, _) => "Nothing needs your signature.".into(),
        (1, 0) => "One slip needs your signature.".into(),
        (n, 0) => format!("{n} slips need your signature."),
        (1, _) => "One slip needs your signature today.".into(),
        (n, 1) => format!("{n} slips need your signature, one of them today."),
        (n, u) => format!("{n} slips need your signature, {u} of them today."),
    };
    format!("{first} {second}")
}

#[cfg(test)]
mod tests {
    use super::headline;

    #[test]
    fn headlines_read_well() {
        assert_eq!(headline(Some(12.4), 7, 2, 90), "Sales are 12% up on last week. 7 slips need your signature, 2 of them today.");
        assert_eq!(headline(None, 0, 0, 0), "No orders yet this week. Nothing needs your signature.");
        assert_eq!(headline(Some(-3.0), 1, 0, 9), "Sales are 3% down on last week. One slip needs your signature.");
    }
}
