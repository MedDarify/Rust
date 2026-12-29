use crate::config::Config;
use crate::error::{self, Result};
use sea_orm::DatabaseConnection;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[derive(Clone)]
pub struct App {
    pub db: DatabaseConnection,
    pub config: Arc<Config>,
    tries: Arc<Mutex<HashMap<String, (u32, Instant)>>>,
}

const WINDOW: Duration = Duration::from_secs(300);
const MAX_TRIES: u32 = 8;

impl App {
    pub fn new(db: DatabaseConnection, config: Config) -> Self {
        Self { db, config: Arc::new(config), tries: Arc::default() }
    }

    /// Counts one sign-in try for this email. Fails after too many in 5 minutes.
    pub fn count_try(&self, email: &str) -> Result<()> {
        let mut tries = self.tries.lock().unwrap();
        tries.retain(|_, (_, since)| since.elapsed() < WINDOW);
        let entry = tries.entry(email.to_string()).or_insert((0, Instant::now()));
        entry.0 += 1;
        if entry.0 > MAX_TRIES { Err(error::too_many()) } else { Ok(()) }
    }

    pub fn clear_tries(&self, email: &str) {
        self.tries.lock().unwrap().remove(email);
    }
}
