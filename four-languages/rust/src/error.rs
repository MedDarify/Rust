use axum::{
    Json,
    extract::rejection::{JsonRejection, QueryRejection},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use sea_orm::{DbErr, SqlErr};
use serde_json::json;

pub enum Error {
    Wrong,
    Taken,
    Database(DbErr),
}

impl From<DbErr> for Error {
    fn from(e: DbErr) -> Self {
        match e.sql_err() {
            Some(SqlErr::UniqueConstraintViolation(_)) => Error::Taken,
            _ => Error::Database(e),
        }
    }
}

impl From<JsonRejection> for Error {
    fn from(_: JsonRejection) -> Self {
        Error::Wrong
    }
}

impl From<QueryRejection> for Error {
    fn from(_: QueryRejection) -> Self {
        Error::Wrong
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Error::Wrong => (StatusCode::BAD_REQUEST, "Check the day, the slot and the name."),
            Error::Taken => (StatusCode::CONFLICT, "This time is taken."),
            Error::Database(e) => {
                eprintln!("{e}");
                (StatusCode::INTERNAL_SERVER_ERROR, "Something went wrong.")
            }
        };
        (status, Json(json!({ "message": message }))).into_response()
    }
}
