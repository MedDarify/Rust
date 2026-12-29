use axum::{
    extract::{Query, State},
    Json,
};

use crate::{
    core::{access::CurrentUser, error::AppResult},
    models::{SearchHit, SearchQuery},
    services::search_service,
    state::AppState,
};

pub async fn search(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(query): Query<SearchQuery>,
) -> AppResult<Json<Vec<SearchHit>>> {
    Ok(Json(search_service::search(&state.pool, &user, query).await?))
}
