use serde::{Deserialize, Serialize};

use super::{Company, Employee};

#[derive(Debug, Clone, Deserialize)]
pub struct Credentials {
    /// Username or email.
    pub username: String,
    pub password: String,
}

/// Everything needed to open a new company in one request.
#[derive(Debug, Clone, Deserialize)]
pub struct Register {
    pub company_name: String,
    pub company_description: Option<String>,
    pub building_name: String,
    pub building_address: Option<String>,
    pub department_name: String,
    /// Further departments in the same building.
    #[serde(default)]
    pub more_departments: Vec<String>,
    pub firstname: String,
    pub lastname: String,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
    pub age: i32,
    pub password: String,
}

/// Who is signed in and what the interface should let them do.
#[derive(Debug, Clone, Serialize)]
pub struct Session {
    pub employee: Employee,
    pub company: Company,
    pub permissions: Vec<String>,
    pub is_super: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateProfile {
    pub firstname: Option<String>,
    pub lastname: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ChangePassword {
    pub current_password: String,
    pub new_password: String,
}
