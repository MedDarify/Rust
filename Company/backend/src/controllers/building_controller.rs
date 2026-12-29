use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult, extract::Body},
    models::{Building, CompanyFilter, CreateBuilding, UpdateBuilding},
    services::building_service,
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(filter): Query<CompanyFilter>,
) -> AppResult<Json<Vec<Building>>> {
    Ok(Json(building_service::list(&state.pool, &user, filter.company_id).await?))
}

pub async fn get_by_id(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Building>> {
    Ok(Json(building_service::get_by_id(&state.pool, &user, id).await?))
}

pub async fn create(
    State(state): State<AppState>,
    user: CurrentUser,
    Body(payload): Body<CreateBuilding>,
) -> AppResult<(StatusCode, Json<Building>)> {
    let created = building_service::create(&state.pool, &user, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<UpdateBuilding>,
) -> AppResult<Json<Building>> {
    Ok(Json(building_service::update(&state.pool, &user, id, payload).await?))
}

pub async fn delete(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    building_service::delete(&state.pool, &user, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
