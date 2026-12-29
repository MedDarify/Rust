mod auth;
mod config;
mod core;
mod db;
mod entities;
mod error;
mod migrations;
mod routes;
mod services;
mod state;

use sea_orm::{ConnectOptions, Database, EntityTrait};
use sea_orm_migration::MigratorTrait;
use std::time::Duration;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt().with_env_filter(tracing_subscriber::EnvFilter::from_default_env()).init();
    let config = config::Config::from_env()?;
    let mut options = ConnectOptions::new(&config.database_url);
    options.max_connections(12).connect_timeout(Duration::from_secs(10)).sqlx_logging(false);
    let db = Database::connect(options).await?;
    migrations::Migrator::up(&db, None).await?;

    let app = state::App::new(db, config);
    if let Err(e) = services::seed::demo(&app.db, &app.config).await {
        tracing::error!(error = e.message, "could not make the sample store");
    }
    if app.config.agent_minutes > 0 {
        tokio::spawn(agent_timer(app.clone()));
    }

    let listener = tokio::net::TcpListener::bind(("0.0.0.0", app.config.port)).await?;
    tracing::info!("listening on {}", listener.local_addr()?);
    axum::serve(listener, routes::all(app)).with_graceful_shutdown(stop()).await?;
    Ok(())
}

/// Lets the agents look at every store now and then.
async fn agent_timer(app: state::App) {
    let mut tick = tokio::time::interval(Duration::from_secs(app.config.agent_minutes * 60));
    loop {
        tick.tick().await;
        let stores = match entities::stores::Entity::find().all(&app.db).await {
            Ok(s) => s,
            Err(e) => {
                tracing::error!(error = %e, "agents could not read the stores");
                continue;
            }
        };
        for store in stores {
            if let Err(e) = services::agents::run(&app.db, store.id, None).await {
                tracing::error!(store = %store.id, error = e.message, "agents failed");
            }
        }
    }
}

async fn stop() {
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).expect("can listen for SIGTERM");
    tokio::select! {
        _ = tokio::signal::ctrl_c() => {}
        _ = term.recv() => {}
    }
}
