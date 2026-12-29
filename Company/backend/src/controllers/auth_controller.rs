use axum::{extract::State, http::StatusCode, Json};
use axum_extra::extract::CookieJar;

use crate::{
    core::{access::CurrentUser, auth, error::AppResult, extract::Body},
    models::{ChangePassword, Credentials, Employee, Register, Session, UpdateProfile},
    services::auth_service,
    state::AppState,
};

pub async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    Body(payload): Body<Credentials>,
) -> AppResult<(CookieJar, StatusCode)> {
    let (id, version) = auth_service::login(&state.pool, &state.login_limiter, payload).await?;
    Ok((jar.add(auth::session_cookie(&state, id, version)?), StatusCode::NO_CONTENT))
}

pub async fn register(
    State(state): State<AppState>,
    jar: CookieJar,
    Body(payload): Body<Register>,
) -> AppResult<(CookieJar, StatusCode)> {
    let (id, version) = auth_service::register(&state.pool, payload).await?;
    Ok((jar.add(auth::session_cookie(&state, id, version)?), StatusCode::CREATED))
}

pub async fn logout(State(state): State<AppState>, jar: CookieJar) -> (CookieJar, StatusCode) {
    (jar.add(auth::cleared_cookie(&state)), StatusCode::NO_CONTENT)
}

pub async fn me(State(state): State<AppState>, user: CurrentUser) -> AppResult<Json<Session>> {
    Ok(Json(auth_service::session(&state.pool, &user).await?))
}

pub async fn update_me(
    State(state): State<AppState>,
    user: CurrentUser,
    Body(payload): Body<UpdateProfile>,
) -> AppResult<Json<Employee>> {
    Ok(Json(auth_service::update_profile(&state.pool, &user, payload).await?))
}

pub async fn change_password(
    State(state): State<AppState>,
    user: CurrentUser,
    jar: CookieJar,
    Body(payload): Body<ChangePassword>,
) -> AppResult<(CookieJar, StatusCode)> {
    let (id, version) = auth_service::change_password(&state.pool, &user, payload).await?;
    Ok((jar.add(auth::session_cookie(&state, id, version)?), StatusCode::NO_CONTENT))
}
