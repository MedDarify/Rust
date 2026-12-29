use axum::{
    routing::{get, put},
    Router,
};

use crate::{controllers::employee_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(employee_controller::list).post(employee_controller::create))
        .route(
            "/{id}",
            get(employee_controller::get_by_id)
                .patch(employee_controller::update)
                .delete(employee_controller::delete),
        )
        .route("/{id}/roles", put(employee_controller::set_roles))
        .route("/{id}/permissions", put(employee_controller::set_permissions))
}
