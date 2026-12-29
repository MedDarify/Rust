use axum::{routing::get, Router};

use crate::{controllers::search_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(search_controller::search))
}
