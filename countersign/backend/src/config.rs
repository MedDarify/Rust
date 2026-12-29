use std::env;

pub struct Config {
    pub database_url: String,
    pub port: u16,
    pub cookie_secure: bool,
    pub agent_minutes: u64,
    /// Email and password of the sample account, when one is wanted.
    pub demo: Option<(String, String)>,
}

fn var(name: &str, default: &str) -> String {
    env::var(name)
        .ok()
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| default.into())
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let password = var("DEMO_PASSWORD", "");
        if !password.is_empty() && password.len() < 8 {
            return Err("DEMO_PASSWORD needs at least 8 characters".into());
        }
        Ok(Self {
            database_url: env::var("DATABASE_URL").map_err(|_| "DATABASE_URL is not set")?,
            port: var("PORT", "8090")
                .parse()
                .map_err(|_| "PORT is not a number")?,
            cookie_secure: var("COOKIE_SECURE", "false") == "true",
            agent_minutes: var("AGENT_INTERVAL_MINUTES", "15")
                .parse()
                .map_err(|_| "AGENT_INTERVAL_MINUTES is not a number")?,
            demo: (!password.is_empty())
                .then(|| (var("DEMO_EMAIL", "demo@countersign.test"), password)),
        })
    }
}
