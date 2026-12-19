use axum::{
    routing::{delete, get},
    Router,
};

use crate::{controllers::task_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/",
            get(task_controller::list).post(task_controller::create),
        )
        .route("/{id}", delete(task_controller::delete))
}