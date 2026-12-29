mod error;
mod visit;

use axum::{
    Json, Router,
    extract::{
        Query, State,
        rejection::{JsonRejection, QueryRejection},
    },
    http::StatusCode,
    routing::get,
};
use chrono::NaiveDate;
use error::Error;
use sea_orm::{ActiveValue::Set, ConnectOptions, Database, DatabaseConnection, QueryOrder, prelude::*};
use serde::Deserialize;
use serde_json::{Value, json};
use visit::Booking;

#[derive(Deserialize)]
struct Which {
    day: NaiveDate,
}

async fn health() -> Json<Value> {
    Json(json!({ "ok": true }))
}

async fn list(State(db): State<DatabaseConnection>, which: Result<Query<Which>, QueryRejection>) -> Result<Json<Vec<visit::Model>>, Error> {
    let Query(which) = which?;
    let found = visit::Entity::find()
        .filter(visit::Column::Day.eq(which.day))
        .order_by_asc(visit::Column::Slot)
        .all(&db)
        .await?;
    Ok(Json(found))
}

async fn book(State(db): State<DatabaseConnection>, body: Result<Json<Booking>, JsonRejection>) -> Result<(StatusCode, Json<visit::Model>), Error> {
    let Json(b) = body?;
    if !b.is_fine() {
        return Err(Error::Wrong);
    }
    let visit = visit::ActiveModel {
        day: Set(b.day),
        slot: Set(b.slot),
        name: Set(b.name.trim().to_owned()),
        ..Default::default()
    };
    Ok((StatusCode::CREATED, Json(visit.insert(&db).await?)))
}

async fn stop() {
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).expect("can listen for SIGTERM");
    term.recv().await;
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut options = ConnectOptions::new(std::env::var("DATABASE_URL")?);
    options.max_connections(10).sqlx_logging(false);
    let db = Database::connect(options).await?;
    let app = Router::new()
        .route("/health", get(health))
        .route("/visits", get(list).post(book))
        .with_state(db);
    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await?;
    axum::serve(listener, app).with_graceful_shutdown(stop()).await?;
    Ok(())
}
