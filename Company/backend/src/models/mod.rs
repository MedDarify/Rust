use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

use crate::core::extract::nullable;

mod activity;
mod analytics;
mod auth;
mod leave;
mod notification;

pub use activity::*;
pub use analytics::*;
pub use auth::*;
pub use leave::*;
pub use notification::*;

/// `?company_id=` on list routes. Only super admins can use it to look at
/// another company; for everyone else it is ignored.
#[derive(Debug, Clone, Deserialize)]
pub struct CompanyFilter {
    pub company_id: Option<Uuid>,
}

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct Company {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub created_at: DateTime<Utc>,
    pub building_count: i64,
    pub employee_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateCompany {
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateCompany {
    pub name: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct Building {
    pub id: Uuid,
    pub company_id: Uuid,
    pub name: String,
    pub address: String,
    pub created_at: DateTime<Utc>,
    pub company_name: String,
    pub department_count: i64,
    pub employee_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateBuilding {
    /// Defaults to the signed-in person's company.
    pub company_id: Option<Uuid>,
    pub name: String,
    pub address: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateBuilding {
    pub name: Option<String>,
    pub address: Option<String>,
}

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct Department {
    pub id: Uuid,
    pub building_id: Uuid,
    pub name: String,
    pub description: String,
    pub admin_id: Option<Uuid>,
    pub manager_id: Option<Uuid>,
    pub product_owner_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub company_id: Uuid,
    pub building_name: String,
    pub admin_name: Option<String>,
    pub manager_name: Option<String>,
    pub product_owner_name: Option<String>,
    pub employee_count: i64,
    pub open_task_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateDepartment {
    pub building_id: Uuid,
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateDepartment {
    pub building_id: Option<Uuid>,
    pub name: Option<String>,
    pub description: Option<String>,
    #[serde(default, deserialize_with = "nullable")]
    pub admin_id: Option<Option<Uuid>>,
    #[serde(default, deserialize_with = "nullable")]
    pub manager_id: Option<Option<Uuid>>,
    #[serde(default, deserialize_with = "nullable")]
    pub product_owner_id: Option<Option<Uuid>>,
}

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct Role {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub created_at: DateTime<Utc>,
    pub permissions: Vec<String>,
    pub member_count: i64,
}

#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct Permission {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Employee {
    pub id: Uuid,
    pub company_id: Uuid,
    pub building_id: Uuid,
    pub department_id: Uuid,
    pub firstname: String,
    pub lastname: String,
    pub username: String,
    pub email: String,
    pub phone: String,
    pub job_title: String,
    pub age: i32,
    /// Empty unless the reader manages salaries or is looking at themselves.
    pub salary: Option<f64>,
    pub is_active: bool,
    pub last_login_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub company_name: String,
    pub building_name: String,
    pub department_name: String,
    pub roles: Vec<String>,
    /// Given to this person directly, on top of what their roles allow.
    pub permissions: Vec<String>,
    pub open_task_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateEmployee {
    pub department_id: Uuid,
    pub firstname: String,
    pub lastname: String,
    pub username: String,
    pub password: String,
    pub email: String,
    pub phone: Option<String>,
    pub job_title: Option<String>,
    pub age: i32,
    pub salary: Option<f64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateEmployee {
    pub department_id: Option<Uuid>,
    pub firstname: Option<String>,
    pub lastname: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub job_title: Option<String>,
    pub age: Option<i32>,
    pub salary: Option<f64>,
    pub is_active: Option<bool>,
}

/// Replaces a set of roles or permissions, by name.
#[derive(Debug, Clone, Deserialize)]
pub struct NameList {
    pub names: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, sqlx::Type, Serialize, Deserialize)]
#[sqlx(type_name = "task_status", rename_all = "SCREAMING_SNAKE_CASE")]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TaskStatus {
    Todo,
    InProgress,
    Done,
}

impl TaskStatus {
    pub fn label(self) -> &'static str {
        match self {
            Self::Todo => "to do",
            Self::InProgress => "in progress",
            Self::Done => "done",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, sqlx::Type, Serialize, Deserialize)]
#[sqlx(type_name = "task_priority", rename_all = "SCREAMING_SNAKE_CASE")]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TaskPriority {
    Low,
    Medium,
    High,
    Urgent,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Task {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub status: TaskStatus,
    pub priority: TaskPriority,
    pub due_date: Option<NaiveDate>,
    pub assigned_by: Uuid,
    pub assigned_to: Uuid,
    pub completed_at: Option<DateTime<Utc>>,
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub company_id: Uuid,
    pub department_id: Uuid,
    pub department_name: String,
    pub assigned_by_name: String,
    pub assigned_to_name: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateTask {
    pub title: String,
    pub description: Option<String>,
    pub status: Option<TaskStatus>,
    pub priority: Option<TaskPriority>,
    pub due_date: Option<NaiveDate>,
    pub assigned_to: Uuid,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UpdateTask {
    pub title: Option<String>,
    pub description: Option<String>,
    pub status: Option<TaskStatus>,
    pub priority: Option<TaskPriority>,
    #[serde(default, deserialize_with = "nullable")]
    pub due_date: Option<Option<NaiveDate>>,
    pub assigned_to: Option<Uuid>,
}

impl UpdateTask {
    /// Moving a task along is open to whoever does it; other edits are not.
    pub fn only_status(&self) -> bool {
        self.title.is_none()
            && self.description.is_none()
            && self.priority.is_none()
            && self.due_date.is_none()
            && self.assigned_to.is_none()
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct TaskFilter {
    pub company_id: Option<Uuid>,
    pub assigned_to: Option<Uuid>,
    pub department_id: Option<Uuid>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SearchQuery {
    pub q: String,
    pub company_id: Option<Uuid>,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct SearchHit {
    pub kind: String,
    pub id: Uuid,
    pub title: String,
    pub detail: String,
}
