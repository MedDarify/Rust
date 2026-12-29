use axum::{routing::get, Router};

use crate::{controllers::analytics_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/overview", get(analytics_controller::overview))
        .route("/tasks", get(analytics_controller::tasks))
        .route("/people", get(analytics_controller::people))
        .route("/payroll", get(analytics_controller::payroll))
}
