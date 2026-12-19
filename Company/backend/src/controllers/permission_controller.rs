use axum::{extract::State, http::StatusCode, Json};

use crate::{models::Permission, services::permission_service, state::AppState};

pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<Permission>>, StatusCode> {
    permission_service::list(&state.pool)
        .await
        .map(Json)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}