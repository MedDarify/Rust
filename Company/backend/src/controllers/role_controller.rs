use axum::{extract::State, http::StatusCode, Json};

use crate::{models::Role, services::role_service, state::AppState};

pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<Role>>, StatusCode> {
    role_service::list(&state.pool)
        .await
        .map(Json)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}