use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    models::{Building, CreateBuilding},
    services::building_service,
    state::AppState,
};

pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<Building>>, StatusCode> {
    building_service::list(&state.pool)
        .await
        .map(Json)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

pub async fn create(
    State(state): State<AppState>,
    Json(payload): Json<CreateBuilding>,
) -> Result<(StatusCode, Json<Building>), StatusCode> {
    building_service::create(&state.pool, payload)
        .await
        .map(|b| (StatusCode::CREATED, Json(b)))
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, StatusCode> {
    match building_service::delete(&state.pool, id).await {
        Ok(true) => Ok(StatusCode::NO_CONTENT),
        Ok(false) => Err(StatusCode::NOT_FOUND),
        Err(_) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}