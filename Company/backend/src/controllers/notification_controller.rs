use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult},
    models::Notification,
    services::notification_service,
    state::AppState,
};

pub async fn list(State(state): State<AppState>, user: CurrentUser) -> AppResult<Json<Vec<Notification>>> {
    Ok(Json(notification_service::list(&state.pool, &user).await?))
}

pub async fn mark_read(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    notification_service::mark_read(&state.pool, &user, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn mark_all_read(State(state): State<AppState>, user: CurrentUser) -> AppResult<StatusCode> {
    notification_service::mark_all_read(&state.pool, &user).await?;
    Ok(StatusCode::NO_CONTENT)
}
