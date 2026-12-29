pub mod admin;
pub mod analytics;
pub mod auth;
pub mod buildings;
pub mod companies;
pub mod departments;
pub mod employees;
pub mod health;
pub mod leave;
pub mod notifications;
pub mod permissions;
pub mod roles;
pub mod search;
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
        .nest("/api/auth", auth::router())
        .nest("/api/companies", companies::router())
        .nest("/api/buildings", buildings::router())
        .nest("/api/departments", departments::router())
        .nest("/api/roles", roles::router())
        .nest("/api/permissions", permissions::router())
        .nest("/api/employees", employees::router())
        .nest("/api/tasks", tasks::router())
        .nest("/api/leave", leave::router())
        .nest("/api/notifications", notifications::router())
        .nest("/api/search", search::router())
        .nest("/api/analytics", analytics::router())
        .nest("/api/admin", admin::router())
        .layer(TraceLayer::new_for_http())
        .layer(cors)
        .with_state(state)
}