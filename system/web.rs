//! Read-only web dashboard: `cargo run -- serve [port]`.
//!
//! The save file is read again on every request, so changes made in the
//! terminal app show up without restarting. Nothing here writes to it: the
//! terminal app keeps its own copy in memory and would overwrite web edits.

use std::path::{Path, PathBuf};
use std::{fs, io};

use axum::extract::{Path as UrlPath, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::get;
use axum::{middleware, Json, Router};
use serde_json::{json, Value};

use crate::badges::{badges_for, KEYS};
use crate::model::{today, CompanySystem};

pub const DEFAULT_PORT: u16 = 7878;
const PAGE: &str = include_str!("web/index.html");
const ART_DIR: &str = "badges";

pub fn serve(data: PathBuf, port: u16) -> io::Result<()> {
    tokio::runtime::Builder::new_current_thread().enable_all().build()?.block_on(async {
        // Loopback only: there is no login, so other machines must not reach it.
        let listener = tokio::net::TcpListener::bind(("127.0.0.1", port))
            .await
            .map_err(|e| io::Error::new(e.kind(), format!("could not use port {port}: {e}")))?;
        println!("\n  Dashboard: http://{}\n  Press Ctrl+C to stop.\n", listener.local_addr()?);
        axum::serve(listener, router(data)).await
    })
}

fn router(data: PathBuf) -> Router {
    Router::new()
        .route("/", get(|| async { Html(PAGE) }))
        .route("/api/dashboard", get(dashboard))
        .route("/badges/{file}", get(badge_art))
        .layer(middleware::map_response(server_header))
        .with_state(data)
}

async fn server_header(mut res: Response) -> Response {
    res.headers_mut().insert(header::SERVER, HeaderValue::from_static("Rust (axum)"));
    res
}

async fn dashboard(State(path): State<PathBuf>) -> Response {
    match CompanySystem::load(&path) {
        Ok(Some(sys)) => Json(view(&sys, Path::new(ART_DIR))).into_response(),
        Ok(None) => problem(
            StatusCode::NOT_FOUND,
            "No company saved yet. Run the terminal app once to set one up, then reload.".into(),
        ),
        Err(e) => problem(
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Could not read {}: {e}", path.display()),
        ),
    }
}

fn problem(status: StatusCode, message: String) -> Response {
    (status, Json(json!({ "error": message }))).into_response()
}

async fn badge_art(UrlPath(file): UrlPath<String>) -> Response {
    // Only known names, so a request can never reach another file.
    let known = file.strip_suffix(".png").is_some_and(|key| KEYS.contains(&key));
    match known.then(|| fs::read(Path::new(ART_DIR).join(&file))) {
        Some(Ok(bytes)) => ([(header::CONTENT_TYPE, "image/png")], bytes).into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

/// What the page needs. Salary, email, phone and age are left out on purpose.
fn view(sys: &CompanySystem, art_dir: &Path) -> Value {
    let art: Vec<&str> =
        KEYS.into_iter().filter(|k| art_dir.join(format!("{k}.png")).is_file()).collect();
    let today = today();
    let tasks: Vec<Value> = sys
        .tasks_by_urgency(today)
        .into_iter()
        .map(|t| {
            json!({
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "status": t.status,
                "priority": t.priority,
                "due": t.due_date,
                "overdue": t.is_overdue(today),
                "assignee": t.assigned_to,
                "assigned_by": sys.employees.get(&t.assigned_by).map(|e| e.full_name()),
            })
        })
        .collect();
    let people: Vec<Value> = sys
        .employees
        .values()
        .map(|e| {
            let badges: Vec<Value> = badges_for(sys, e)
                .iter()
                .map(|b| {
                    json!({
                        "key": b.key, "name": b.name, "how": b.how,
                        "have": b.have.min(b.need), "need": b.need, "earned": b.earned(),
                    })
                })
                .collect();
            json!({
                "id": e.id,
                "name": e.full_name(),
                "username": e.username,
                "department": sys.department_name(e.department_id),
                "roles": sys.role_names(e.role_ids.iter().copied()),
                "badges": badges,
            })
        })
        .collect();
    json!({
        "company": sys.company.name,
        "today": today,
        "art": art,
        "tasks": tasks,
        "people": people,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn view_has_tasks_and_badges_but_no_private_details() {
        let mut sys = CompanySystem::new("Acme".into(), "Test".into());
        sys.seed_mock_data();
        let view = view(&sys, Path::new("no-such-dir"));
        assert_eq!(view["tasks"].as_array().unwrap().len(), 3);
        assert_eq!(view["people"][0]["badges"].as_array().unwrap().len(), KEYS.len());
        let text = view.to_string();
        for private in ["8200", "@company.com", "555-", "pass123", "salary"] {
            assert!(!text.contains(private), "{private} leaked");
        }
    }
}
