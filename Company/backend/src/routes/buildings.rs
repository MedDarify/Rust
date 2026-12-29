use axum::{routing::get, Router};

use crate::{controllers::building_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(building_controller::list).post(building_controller::create))
        .route(
            "/{id}",
            get(building_controller::get_by_id)
                .patch(building_controller::update)
                .delete(building_controller::delete),
        )
}
