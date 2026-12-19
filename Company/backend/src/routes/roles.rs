use axum::{routing::get, Router};

use crate::{controllers::role_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new().route("/", get(role_controller::list))
}