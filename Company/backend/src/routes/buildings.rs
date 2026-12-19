use axum::{
    routing::{delete, get},
    Router,
};

use crate::{controllers::building_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/",
            get(building_controller::list).post(building_controller::create),
        )
        .route("/{id}", delete(building_controller::delete))
}