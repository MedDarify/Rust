use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

use super::NamedCount;

#[derive(Debug, Clone, Deserialize)]
pub struct AnalyticsQuery {
    pub company_id: Option<Uuid>,
    /// Length of the time charts, 4 to 52. Defaults to 12.
    pub weeks: Option<i32>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Totals {
    pub buildings: i64,
    pub departments: i64,
    pub employees: i64,
    pub tasks: i64,
    pub open_tasks: i64,
    pub overdue_tasks: i64,
    pub done_tasks: i64,
    pub completed_this_week: i64,
    pub completed_last_week: i64,
    pub pending_leave: i64,
    pub away_today: i64,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct WeekPoint {
    pub week: NaiveDate,
    pub opened: i64,
    pub completed: i64,
    /// Average days from created to done, for tasks finished that week.
    pub cycle_days: Option<f64>,
}

/// One floor of the building chart.
#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Floor {
    pub department_id: Uuid,
    pub department_name: String,
    pub building_id: Uuid,
    pub building_name: String,
    pub people: i64,
    pub todo: i64,
    pub in_progress: i64,
    pub done: i64,
    pub overdue_todo: i64,
    pub overdue_in_progress: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Overview {
    pub totals: Totals,
    pub weeks: Vec<WeekPoint>,
    pub floors: Vec<Floor>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Workload {
    pub employee_id: Uuid,
    pub name: String,
    pub todo: i64,
    pub in_progress: i64,
    pub overdue: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskAnalytics {
    pub weeks: Vec<WeekPoint>,
    pub by_status: Vec<NamedCount>,
    pub open_by_priority: Vec<NamedCount>,
    pub workload: Vec<Workload>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct MonthHeadcount {
    pub month: NaiveDate,
    pub joined: i64,
    pub headcount: i64,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct LeaveMonth {
    pub month: NaiveDate,
    pub vacation: i64,
    pub sick: i64,
    pub personal: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct PeopleAnalytics {
    pub by_department: Vec<NamedCount>,
    pub by_role: Vec<NamedCount>,
    pub by_age: Vec<NamedCount>,
    pub headcount: Vec<MonthHeadcount>,
    pub leave_days: Vec<LeaveMonth>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct DepartmentPay {
    pub department_id: Uuid,
    pub department_name: String,
    pub people: i64,
    pub total: f64,
    pub average: f64,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct PayTotals {
    pub people: i64,
    pub total: f64,
    pub average: f64,
    pub median: f64,
    pub unset: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Payroll {
    pub totals: PayTotals,
    pub by_department: Vec<DepartmentPay>,
    pub bands: Vec<NamedCount>,
}
