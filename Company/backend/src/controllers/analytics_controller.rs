use axum::{
    extract::{Query, State},
    Json,
};

use crate::{
    core::{access::CurrentUser, error::AppResult},
    models::{AnalyticsQuery, Overview, Payroll, PeopleAnalytics, TaskAnalytics},
    services::analytics_service,
    state::AppState,
};

pub async fn overview(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<AnalyticsQuery>,
) -> AppResult<Json<Overview>> {
    Ok(Json(analytics_service::overview(&state.pool, &user, query).await?))
}

pub async fn tasks(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<AnalyticsQuery>,
) -> AppResult<Json<TaskAnalytics>> {
    Ok(Json(analytics_service::tasks(&state.pool, &user, query).await?))
}

pub async fn people(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<AnalyticsQuery>,
) -> AppResult<Json<PeopleAnalytics>> {
    Ok(Json(analytics_service::people(&state.pool, &user, query).await?))
}

pub async fn payroll(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<AnalyticsQuery>,
) -> AppResult<Json<Payroll>> {
    Ok(Json(analytics_service::payroll(&state.pool, &user, query).await?))
}
