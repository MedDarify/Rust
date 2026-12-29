use axum::{
    routing::{get, patch},
    Router,
};

use crate::{controllers::leave_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(leave_controller::list).post(leave_controller::create))
        .route("/{id}", patch(leave_controller::decide))
}
