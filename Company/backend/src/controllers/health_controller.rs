use axum::{extract::State, http::StatusCode, Json};

use crate::{
    services::health_service::{self, Health},
    state::AppState,
};

pub async fn health(State(state): State<AppState>) -> (StatusCode, Json<Health>) {
    match health_service::check_health(&state.pool).await {
        Ok(body) => (StatusCode::OK, Json(body)),
        Err(body) => (StatusCode::SERVICE_UNAVAILABLE, Json(body)),
    }
}