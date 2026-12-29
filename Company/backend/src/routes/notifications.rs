use axum::{
    routing::{get, post},
    Router,
};

use crate::{controllers::notification_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(notification_controller::list))
        .route("/read", post(notification_controller::mark_all_read))
        .route("/{id}/read", post(notification_controller::mark_read))
}
