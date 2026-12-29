use std::{env, error::Error};

use axum::http::HeaderValue;

pub struct Config {
    pub database_url: String,
    pub jwt_secret: String,
    pub cors_origin: HeaderValue,
    pub port: u16,
    pub cookie_secure: bool,
    /// Set only when SEED_DEMO_DATA=true.
    pub demo_password: Option<String>,
}

impl Config {
    pub fn from_env() -> Result<Self, Box<dyn Error>> {
        let database_url = required_env("DATABASE_URL")?;
        let jwt_secret = required_env("JWT_SECRET")?;
        if jwt_secret.len() < 32 {
            return Err("JWT_SECRET must be at least 32 characters long".into());
        }

        let cors_origin: HeaderValue = env::var("CORS_ORIGIN")
            .unwrap_or_else(|_| "http://localhost:3000".to_string())
            .parse()?;

        let port: u16 = env::var("APP_PORT")
            .unwrap_or_else(|_| "8080".to_string())
            .parse()?;

        let demo_password = if flag("SEED_DEMO_DATA") {
            let password = required_env("DEMO_PASSWORD")?;
            if password.len() < 8 {
                return Err("DEMO_PASSWORD must be at least 8 characters long".into());
            }
            Some(password)
        } else {
            None
        };

        Ok(Self {
            database_url,
            jwt_secret,
            cors_origin,
            port,
            cookie_secure: flag("COOKIE_SECURE"),
            demo_password,
        })
    }
}

fn required_env(name: &str) -> Result<String, Box<dyn Error>> {
    env::var(name).map_err(|_| format!("missing required environment variable: {name}").into())
}

fn flag(name: &str) -> bool {
    env::var(name).is_ok_and(|value| matches!(value.trim(), "1" | "true" | "yes"))
}
