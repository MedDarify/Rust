use axum::{routing::get, Router};

use crate::{controllers::activity_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/activity", get(activity_controller::page))
        .route("/activity/stats", get(activity_controller::stats))
}
