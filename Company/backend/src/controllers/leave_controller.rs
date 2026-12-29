use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult, extract::Body},
    models::{CompanyFilter, CreateLeave, DecideLeave, LeaveRequest},
    services::leave_service,
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(filter): Query<CompanyFilter>,
) -> AppResult<Json<Vec<LeaveRequest>>> {
    Ok(Json(leave_service::list(&state.pool, &user, filter.company_id).await?))
}

pub async fn create(
    State(state): State<AppState>,
    user: CurrentUser,
    Body(payload): Body<CreateLeave>,
) -> AppResult<(StatusCode, Json<LeaveRequest>)> {
    let created = leave_service::create(&state.pool, &user, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn decide(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<DecideLeave>,
) -> AppResult<Json<LeaveRequest>> {
    Ok(Json(leave_service::decide(&state.pool, &user, id, payload.status).await?))
}
