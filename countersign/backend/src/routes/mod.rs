//! The web side. Each file is one part of the app.
use crate::state::App;
use axum::Router;
use axum::routing::get;
use tower_http::trace::TraceLayer;

mod agents;
mod alerts;
mod ask;
mod auth;
mod channels;
mod customers;
mod decisions;
mod home;
mod insights;
mod orders;
mod products;
mod team;

pub fn all(app: App) -> Router {
    let api = Router::new()
        .route("/health", get(|| async { "ok" }))
        .merge(auth::routes())
        .merge(home::routes())
        .merge(decisions::routes())
        .merge(orders::routes())
        .merge(products::routes())
        .merge(customers::routes())
        .merge(agents::routes())
        .merge(channels::routes())
        .merge(alerts::routes())
        .merge(insights::routes())
        .merge(team::routes())
        .merge(ask::routes());
    Router::new().nest("/api", api).layer(TraceLayer::new_for_http()).with_state(app)
}
