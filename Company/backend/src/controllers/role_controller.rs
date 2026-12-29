use axum::{
    extract::{Path, Query, State},
    Json,
};
use uuid::Uuid;

use crate::{
    core::{access::CurrentUser, error::AppResult, extract::Body},
    models::{CompanyFilter, NameList, Role},
    services::role_service,
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(filter): Query<CompanyFilter>,
) -> AppResult<Json<Vec<Role>>> {
    Ok(Json(role_service::list(&state.pool, &user, filter.company_id).await?))
}

pub async fn set_permissions(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    Body(payload): Body<NameList>,
) -> AppResult<Json<Role>> {
    Ok(Json(role_service::set_permissions(&state.pool, &user, id, payload.names).await?))
}
