use axum::{routing::get, Router};

use crate::{controllers::health_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new().route("/health", get(health_controller::health))
}