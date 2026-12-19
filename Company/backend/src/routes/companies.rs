use axum::{
    routing::{delete, get},
    Router,
};

use crate::{controllers::company_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/",
            get(company_controller::list).post(company_controller::create),
        )
        .route(
            "/{id}",
            get(company_controller::get_by_id).delete(company_controller::delete),
        )
}