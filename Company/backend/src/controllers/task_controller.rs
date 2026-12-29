use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult, extract::Body},
    models::{CreateTask, Task, TaskFilter, UpdateTask},
    services::task_service,
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(filter): Query<TaskFilter>,
) -> AppResult<Json<Vec<Task>>> {
    Ok(Json(task_service::list(&state.pool, &user, filter).await?))
}

pub async fn get_by_id(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Task>> {
    Ok(Json(task_service::get_by_id(&state.pool, &user, id).await?))
}

pub async fn create(
    State(state): State<AppState>,
    user: CurrentUser,
    Body(payload): Body<CreateTask>,
) -> AppResult<(StatusCode, Json<Task>)> {
    let created = task_service::create(&state.pool, &user, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<UpdateTask>,
) -> AppResult<Json<Task>> {
    Ok(Json(task_service::update(&state.pool, &user, id, payload).await?))
}

pub async fn delete(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    task_service::delete(&state.pool, &user, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
