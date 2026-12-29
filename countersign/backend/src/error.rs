use axum::Json;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use sea_orm::{DbErr, SqlErr, TransactionError};
use serde_json::json;

/// What the browser gets when something goes wrong. `message` is shown to people.
#[derive(Debug)]
pub struct AppError {
    pub status: StatusCode,
    pub message: String,
    /// The form field the message belongs to.
    pub field: Option<&'static str>,
}

pub type Result<T, E = AppError> = std::result::Result<T, E>;
pub type Api<T> = Result<Json<T>>;

fn new(status: StatusCode, message: impl Into<String>) -> AppError {
    AppError { status, message: message.into(), field: None }
}

pub fn bad(message: impl Into<String>) -> AppError {
    new(StatusCode::BAD_REQUEST, message)
}
pub fn field(field: &'static str, message: impl Into<String>) -> AppError {
    AppError { field: Some(field), ..new(StatusCode::UNPROCESSABLE_ENTITY, message) }
}
pub fn conflict(message: impl Into<String>) -> AppError {
    new(StatusCode::CONFLICT, message)
}
pub fn forbidden() -> AppError {
    new(StatusCode::FORBIDDEN, "Your role can't do this. Ask an admin of the store.")
}
pub fn signed_out() -> AppError {
    new(StatusCode::UNAUTHORIZED, "Sign in to continue.")
}
pub fn too_many() -> AppError {
    new(StatusCode::TOO_MANY_REQUESTS, "Too many tries. Wait 5 minutes, then try again.")
}
pub fn missing(what: &str) -> AppError {
    new(StatusCode::NOT_FOUND, format!("This {what} doesn't exist, or it belongs to another store."))
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        (self.status, Json(json!({ "message": self.message, "field": self.field }))).into_response()
    }
}

impl From<DbErr> for AppError {
    fn from(e: DbErr) -> Self {
        if let Some(SqlErr::UniqueConstraintViolation(_)) = e.sql_err() {
            return conflict("Something with this name or number already exists.");
        }
        tracing::error!(error = %e, "database error");
        new(StatusCode::INTERNAL_SERVER_ERROR, "Something broke on our side. Try again in a moment.")
    }
}
impl From<TransactionError<AppError>> for AppError {
    fn from(e: TransactionError<AppError>) -> Self {
        match e {
            TransactionError::Connection(e) => e.into(),
            TransactionError::Transaction(e) => e,
        }
    }
}
impl From<JsonRejection> for AppError {
    fn from(e: JsonRejection) -> Self {
        bad(e.body_text())
    }
}
impl From<QueryRejection> for AppError {
    fn from(e: QueryRejection) -> Self {
        bad(e.body_text())
    }
}

/// Like axum's own, but a bad body answers in our error format.
#[derive(axum::extract::FromRequest)]
#[from_request(via(axum::Json), rejection(AppError))]
pub struct Body<T>(pub T);

#[derive(axum::extract::FromRequestParts)]
#[from_request(via(axum::extract::Query), rejection(AppError))]
pub struct Query<T>(pub T);
