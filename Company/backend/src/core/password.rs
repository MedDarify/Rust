use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};

use super::error::{AppError, AppResult};

/// Hashes with Argon2id. Runs off the async threads because it is slow on purpose.
pub async fn hash(password: String) -> AppResult<String> {
    tokio::task::spawn_blocking(move || {
        Argon2::default()
            .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
            .map(|hash| hash.to_string())
            .map_err(|error| AppError::Internal(error.to_string()))
    })
    .await
    .map_err(|error| AppError::Internal(error.to_string()))?
}

/// `stored` is `None` for an unknown account. The same work is done either way,
/// so response time does not reveal which usernames exist.
pub async fn verify(password: String, stored: Option<String>) -> AppResult<bool> {
    tokio::task::spawn_blocking(move || {
        let argon = Argon2::default();
        let parsed = stored.as_deref().and_then(|hash| PasswordHash::new(hash).ok());
        match parsed {
            Some(hash) => argon.verify_password(password.as_bytes(), &hash).is_ok(),
            None => {
                let _ = argon
                    .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
                    .is_ok();
                false
            }
        }
    })
    .await
    .map_err(|error| AppError::Internal(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn round_trip() {
        let stored = hash("correct horse".into()).await.unwrap();
        assert!(stored.starts_with("$argon2id$"));
        assert!(verify("correct horse".into(), Some(stored.clone())).await.unwrap());
        assert!(!verify("wrong horse".into(), Some(stored)).await.unwrap());
        // Placeholder values from the first migrations are not valid hashes.
        assert!(!verify("hashed_pw_1".into(), Some("hashed_pw_1".into())).await.unwrap());
        assert!(!verify("anything".into(), None).await.unwrap());
    }
}
