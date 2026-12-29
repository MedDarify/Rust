use axum::{routing::get, Router};

use crate::{controllers::task_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(task_controller::list).post(task_controller::create))
        .route(
            "/{id}",
            get(task_controller::get_by_id)
                .patch(task_controller::update)
                .delete(task_controller::delete),
        )
}
