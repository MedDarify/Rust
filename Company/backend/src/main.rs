mod config;
mod controllers;
mod core;
mod db;
mod models;
mod routes;
mod services;
mod shutdown;
mod state;

use std::{error::Error, net::SocketAddr};

use tracing_subscriber::EnvFilter;

use crate::{config::Config, state::AppState};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
        .init();

    let config = Config::from_env()?;
    tracing::info!(
        port = config.port,
        cors_origin = ?config.cors_origin,
        "configuration loaded"
    );

    let pool = db::init_pool(&config.database_url).await?;
    tracing::info!("database pool ready");

    if let Some(password) = &config.demo_password {
        core::demo::load(&pool, password)
            .await
            .map_err(|error| format!("could not load the demo data: {error:?}"))?;
    }

    let state = AppState {
        pool,
        jwt_secret: config.jwt_secret,
        cookie_secure: config.cookie_secure,
        login_limiter: Default::default(),
    };

    let app = routes::build_router(state, config.cors_origin);

    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    let listener = tokio::net::TcpListener::bind(addr).await?;
    tracing::info!("listening on {addr}");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown::shutdown_signal())
        .await?;

    Ok(())
}