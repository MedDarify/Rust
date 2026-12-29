use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Activity {
    pub id: i64,
    pub actor_id: Option<Uuid>,
    pub actor_name: String,
    pub action: String,
    pub entity: String,
    pub entity_id: Option<Uuid>,
    pub summary: String,
    pub company_name: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ActivityQuery {
    pub company_id: Option<Uuid>,
    pub action: Option<String>,
    pub entity: Option<String>,
    pub q: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ActivityPage {
    pub items: Vec<Activity>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ActivityStatsQuery {
    pub company_id: Option<Uuid>,
    pub days: Option<i32>,
    /// Minutes to add to UTC to get the reader's local time.
    pub tz_offset: Option<i32>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct ActivityDay {
    pub day: NaiveDate,
    pub created: i64,
    pub updated: i64,
    pub deleted: i64,
    pub signed_in: i64,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct HourCell {
    /// 1 = Monday … 7 = Sunday.
    pub weekday: i32,
    pub hour: i32,
    pub count: i64,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct NamedCount {
    pub name: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ActivityStats {
    pub total: i64,
    /// Same number of days, right before this period.
    pub previous_total: i64,
    pub active_people: i64,
    pub sign_ins: i64,
    pub deletions: i64,
    pub by_day: Vec<ActivityDay>,
    pub by_entity: Vec<NamedCount>,
    pub by_actor: Vec<NamedCount>,
    pub by_hour: Vec<HourCell>,
}
