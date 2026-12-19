use axum::{
    routing::{delete, get},
    Router,
};

use crate::{controllers::employee_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/",
            get(employee_controller::list).post(employee_controller::create),
        )
        .route("/{id}", delete(employee_controller::delete))
}