use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult, extract::Body},
    models::{Company, CreateCompany, UpdateCompany},
    services::company_service,
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
) -> AppResult<Json<Vec<Company>>> {
    Ok(Json(company_service::list(&state.pool, &user).await?))
}

pub async fn get_by_id(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Company>> {
    Ok(Json(company_service::get_by_id(&state.pool, &user, id).await?))
}

pub async fn create(
    State(state): State<AppState>,
    user: CurrentUser,
    Body(payload): Body<CreateCompany>,
) -> AppResult<(StatusCode, Json<Company>)> {
    let created = company_service::create(&state.pool, &user, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<UpdateCompany>,
) -> AppResult<Json<Company>> {
    Ok(Json(company_service::update(&state.pool, &user, id, payload).await?))
}

pub async fn delete(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    company_service::delete(&state.pool, &user, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
