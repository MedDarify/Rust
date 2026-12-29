use axum::{routing::get, Router};

use crate::{controllers::department_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(department_controller::list).post(department_controller::create))
        .route(
            "/{id}",
            get(department_controller::get_by_id)
                .patch(department_controller::update)
                .delete(department_controller::delete),
        )
}
