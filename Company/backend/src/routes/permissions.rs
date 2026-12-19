use axum::{routing::get, Router};

use crate::{controllers::permission_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new().route("/", get(permission_controller::list))
}