use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    models::{Company, CreateCompany},
    services::company_service,
    state::AppState,
};

pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<Company>>, StatusCode> {
    company_service::list(&state.pool)
        .await
        .map(Json)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<Company>, StatusCode> {
    match company_service::get_by_id(&state.pool, id).await {
        Ok(Some(company)) => Ok(Json(company)),
        Ok(None) => Err(StatusCode::NOT_FOUND),
        Err(_) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}

pub async fn create(
    State(state): State<AppState>,
    Json(payload): Json<CreateCompany>,
) -> Result<(StatusCode, Json<Company>), StatusCode> {
    company_service::create(&state.pool, payload)
        .await
        .map(|company| (StatusCode::CREATED, Json(company)))
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, StatusCode> {
    match company_service::delete(&state.pool, id).await {
        Ok(true) => Ok(StatusCode::NO_CONTENT),
        Ok(false) => Err(StatusCode::NOT_FOUND),
        Err(_) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}