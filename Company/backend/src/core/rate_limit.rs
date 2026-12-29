use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use super::error::{AppError, AppResult};

const MAX_FAILURES: usize = 10;
const WINDOW: Duration = Duration::from_secs(5 * 60);

/// Counts failed sign-ins per account name, in memory.
#[derive(Clone, Default)]
pub struct LoginLimiter(Arc<Mutex<HashMap<String, Vec<Instant>>>>);

impl LoginLimiter {
    pub fn check(&self, key: &str) -> AppResult<()> {
        let mut failures = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        failures.retain(|_, times| {
            times.retain(|time| time.elapsed() < WINDOW);
            !times.is_empty()
        });
        match failures.get(key) {
            Some(times) if times.len() >= MAX_FAILURES => Err(AppError::TooManyRequests),
            _ => Ok(()),
        }
    }

    pub fn failed(&self, key: &str) {
        let mut failures = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        failures.entry(key.to_string()).or_default().push(Instant::now());
    }

    pub fn succeeded(&self, key: &str) {
        let mut failures = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        failures.remove(key);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_after_ten_failures_and_resets_on_success() {
        let limiter = LoginLimiter::default();
        for _ in 0..MAX_FAILURES {
            assert!(limiter.check("karim").is_ok());
            limiter.failed("karim");
        }
        assert!(limiter.check("karim").is_err());
        assert!(limiter.check("salma").is_ok());
        limiter.succeeded("karim");
        assert!(limiter.check("karim").is_ok());
    }
}
