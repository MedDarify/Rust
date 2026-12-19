pub mod buildings;
pub mod companies;
pub mod departments;
pub mod employees;
pub mod health;
pub mod permissions;
pub mod roles;
pub mod tasks;

use axum::{
    http::{
        header::{AUTHORIZATION, CONTENT_TYPE},
        HeaderValue, Method,
    },
    Router,
};
use tower_http::{cors::CorsLayer, trace::TraceLayer};

use crate::state::AppState;

pub fn build_router(state: AppState, cors_origin: HeaderValue) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(cors_origin)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::QUERY,
        ])
        .allow_headers([AUTHORIZATION, CONTENT_TYPE])
        .allow_credentials(true);

    Router::new()
        .merge(health::router())
        .nest("/api/companies", companies::router())
        .nest("/api/buildings", buildings::router())
        .nest("/api/departments", departments::router())
        .nest("/api/roles", roles::router())
        .nest("/api/permissions", permissions::router())
        .nest("/api/employees", employees::router())
        .nest("/api/tasks", tasks::router())
        .layer(TraceLayer::new_for_http())
        .layer(cors)
        .with_state(state)
}