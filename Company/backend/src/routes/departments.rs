use axum::{
    routing::{delete, get},
    Router,
};

use crate::{controllers::department_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/",
            get(department_controller::list).post(department_controller::create),
        )
        .route("/{id}", delete(department_controller::delete))
}