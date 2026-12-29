use axum::{
    routing::{get, put},
    Router,
};

use crate::{controllers::role_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(role_controller::list))
        .route("/{id}/permissions", put(role_controller::set_permissions))
}
