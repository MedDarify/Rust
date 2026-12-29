use axum::{
    extract::{Query, State},
    Json,
};

use crate::{
    core::{access::CurrentUser, error::AppResult},
    models::{ActivityPage, ActivityQuery, ActivityStats, ActivityStatsQuery},
    services::activity_service,
    state::AppState,
};

pub async fn page(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<ActivityQuery>,
) -> AppResult<Json<ActivityPage>> {
    Ok(Json(activity_service::page(&state.pool, &user, query).await?))
}

pub async fn stats(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<ActivityStatsQuery>,
) -> AppResult<Json<ActivityStats>> {
    Ok(Json(activity_service::stats(&state.pool, &user, query).await?))
}
