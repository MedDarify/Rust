use axum::{extract::State, Json};

use crate::{
    core::{access::CurrentUser, error::AppResult},
    models::Permission,
    services::permission_service,
    state::AppState,
};

pub async fn list(State(state): State<AppState>, _user: CurrentUser) -> AppResult<Json<Vec<Permission>>> {
    Ok(Json(permission_service::list(&state.pool).await?))
}
