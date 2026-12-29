use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult, extract::Body},
    models::{CompanyFilter, CreateDepartment, Department, UpdateDepartment},
    services::department_service,
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(filter): Query<CompanyFilter>,
) -> AppResult<Json<Vec<Department>>> {
    Ok(Json(department_service::list(&state.pool, &user, filter.company_id).await?))
}

pub async fn get_by_id(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Department>> {
    Ok(Json(department_service::get_by_id(&state.pool, &user, id).await?))
}

pub async fn create(
    State(state): State<AppState>,
    user: CurrentUser,
    Body(payload): Body<CreateDepartment>,
) -> AppResult<(StatusCode, Json<Department>)> {
    let created = department_service::create(&state.pool, &user, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<UpdateDepartment>,
) -> AppResult<Json<Department>> {
    Ok(Json(department_service::update(&state.pool, &user, id, payload).await?))
}

pub async fn delete(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    department_service::delete(&state.pool, &user, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
