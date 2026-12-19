use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    models::{CreateDepartment, Department},
    services::department_service,
    state::AppState,
};

pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<Department>>, StatusCode> {
    department_service::list(&state.pool)
        .await
        .map(Json)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

pub async fn create(
    State(state): State<AppState>,
    Json(payload): Json<CreateDepartment>,
) -> Result<(StatusCode, Json<Department>), StatusCode> {
    department_service::create(&state.pool, payload)
        .await
        .map(|d| (StatusCode::CREATED, Json(d)))
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, StatusCode> {
    match department_service::delete(&state.pool, id).await {
        Ok(true) => Ok(StatusCode::NO_CONTENT),
        Ok(false) => Err(StatusCode::NOT_FOUND),
        Err(_) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}