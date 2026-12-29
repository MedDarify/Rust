use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

pub type AppResult<T> = Result<T, AppError>;

/// Every failure the API can answer with. Always sent as `{ "message": "…" }`.
#[derive(Debug)]
pub enum AppError {
    BadRequest(String),
    Unauthorized(&'static str),
    Forbidden(&'static str),
    NotFound(&'static str),
    Conflict(String),
    TooManyRequests,
    /// Details go to the server log, never to the client.
    Internal(String),
}

impl AppError {
    pub fn bad(message: impl Into<String>) -> Self {
        Self::BadRequest(message.into())
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Self::BadRequest(message) => (StatusCode::UNPROCESSABLE_ENTITY, message),
            Self::Unauthorized(message) => (StatusCode::UNAUTHORIZED, message.to_string()),
            Self::Forbidden(message) => (StatusCode::FORBIDDEN, message.to_string()),
            Self::NotFound(what) => (StatusCode::NOT_FOUND, format!("{what} not found.")),
            Self::Conflict(message) => (StatusCode::CONFLICT, message),
            Self::TooManyRequests => (
                StatusCode::TOO_MANY_REQUESTS,
                "Too many failed sign-ins. Wait five minutes and try again.".to_string(),
            ),
            Self::Internal(detail) => {
                tracing::error!(%detail, "request failed");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Something went wrong on the server.".to_string(),
                )
            }
        };
        (status, Json(json!({ "message": message }))).into_response()
    }
}

impl From<sqlx::Error> for AppError {
    fn from(error: sqlx::Error) -> Self {
        let Some(db) = error.as_database_error() else {
            return Self::Internal(error.to_string());
        };
        match db.kind() {
            sqlx::error::ErrorKind::UniqueViolation => {
                Self::Conflict(match db.constraint() {
                    Some("employees_username_key") => "That username is already taken.".into(),
                    Some("employees_email_key") => "That email is already in use.".into(),
                    _ => "That already exists.".into(),
                })
            }
            sqlx::error::ErrorKind::ForeignKeyViolation => Self::Conflict(match db.table() {
                Some("tasks") => {
                    "This person still has tasks. Reassign or delete those tasks first.".into()
                }
                Some("employees") => "People still work here. Move them somewhere else first.".into(),
                _ => "Something else still depends on this.".into(),
            }),
            sqlx::error::ErrorKind::CheckViolation => {
                Self::BadRequest("One of the values is out of range.".into())
            }
            _ => Self::Internal(error.to_string()),
        }
    }
}
