use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult, extract::Body},
    models::{CompanyFilter, CreateEmployee, Employee, NameList, UpdateEmployee},
    services::employee_service,
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(filter): Query<CompanyFilter>,
) -> AppResult<Json<Vec<Employee>>> {
    Ok(Json(employee_service::list(&state.pool, &user, filter.company_id).await?))
}

pub async fn get_by_id(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Employee>> {
    Ok(Json(employee_service::get_by_id(&state.pool, &user, id).await?))
}

pub async fn create(
    State(state): State<AppState>,
    user: CurrentUser,
    Body(payload): Body<CreateEmployee>,
) -> AppResult<(StatusCode, Json<Employee>)> {
    let created = employee_service::create(&state.pool, &user, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<UpdateEmployee>,
) -> AppResult<Json<Employee>> {
    Ok(Json(employee_service::update(&state.pool, &user, id, payload).await?))
}

pub async fn delete(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    employee_service::delete(&state.pool, &user, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn set_roles(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<NameList>,
) -> AppResult<Json<Employee>> {
    Ok(Json(employee_service::set_roles(&state.pool, &user, id, payload.names).await?))
}

pub async fn set_permissions(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<NameList>,
) -> AppResult<Json<Employee>> {
    Ok(Json(employee_service::set_permissions(&state.pool, &user, id, payload.names).await?))
}
