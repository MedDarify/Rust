use axum::{
    routing::{get, post, put},
    Router,
};

use crate::{controllers::auth_controller, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/login", post(auth_controller::login))
        .route("/register", post(auth_controller::register))
        .route("/logout", post(auth_controller::logout))
        .route("/me", get(auth_controller::me).patch(auth_controller::update_me))
        .route("/password", put(auth_controller::change_password))
}
