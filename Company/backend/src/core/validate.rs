use super::error::{AppError, AppResult};

/// Trims a required text field and checks its length.
pub fn required(label: &str, value: &str, max: usize) -> AppResult<String> {
    let value = value.trim();
    if value.is_empty() {
        return Err(AppError::bad(format!("{label} is required.")));
    }
    limited(label, value, max)
}

/// Trims an optional text field and checks its length.
pub fn limited(label: &str, value: &str, max: usize) -> AppResult<String> {
    let value = value.trim();
    if value.chars().count() > max {
        return Err(AppError::bad(format!("{label} can be at most {max} characters.")));
    }
    Ok(value.to_string())
}

pub fn email(value: &str) -> AppResult<String> {
    let value = required("Email", value, 254)?.to_lowercase();
    let valid = value.split_once('@').is_some_and(|(name, domain)| {
        !name.is_empty()
            && !domain.contains('@')
            && domain.contains('.')
            && !domain.starts_with('.')
            && !domain.ends_with('.')
    });
    if !valid || value.chars().any(char::is_whitespace) {
        return Err(AppError::bad("Enter a valid email address."));
    }
    Ok(value)
}

pub fn username(value: &str) -> AppResult<String> {
    let value = required("Username", value, 40)?.to_lowercase();
    let allowed = |c: char| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-');
    if value.len() < 3 || !value.chars().all(allowed) {
        return Err(AppError::bad(
            "Usernames need at least 3 characters: letters, digits, dots, dashes or underscores.",
        ));
    }
    Ok(value)
}

pub fn password(value: &str) -> AppResult<()> {
    let length = value.chars().count();
    if !(8..=128).contains(&length) {
        return Err(AppError::bad("Passwords need 8 to 128 characters."));
    }
    Ok(())
}

pub fn age(value: i32) -> AppResult<i32> {
    if !(16..=100).contains(&value) {
        return Err(AppError::bad("Age must be between 16 and 100."));
    }
    Ok(value)
}

pub fn salary(value: f64) -> AppResult<f64> {
    if !value.is_finite() || !(0.0..=1e9).contains(&value) {
        return Err(AppError::bad("Salary must be zero or more."));
    }
    Ok(value)
}

/// Turns what someone typed into a safe `ILIKE` pattern.
pub fn like_pattern(query: &str) -> String {
    let escaped = query
        .trim()
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    format!("%{escaped}%")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn emails() {
        assert_eq!(email(" Karim@AtlasTech.ma ").unwrap(), "karim@atlastech.ma");
        for bad in ["", "karim", "@atlas.ma", "a@b", "a@b.", "a b@c.ma", "a@b@c.ma"] {
            assert!(email(bad).is_err(), "{bad:?} should be rejected");
        }
    }

    #[test]
    fn usernames() {
        assert_eq!(username("KBenali").unwrap(), "kbenali");
        for bad in ["ab", "has space", "é-accent", "semi;colon"] {
            assert!(username(bad).is_err(), "{bad:?} should be rejected");
        }
    }

    #[test]
    fn salaries_must_be_real_numbers() {
        assert!(salary(0.0).is_ok());
        assert!(salary(-1.0).is_err());
        assert!(salary(f64::NAN).is_err());
        assert!(salary(f64::INFINITY).is_err());
    }

    #[test]
    fn like_wildcards_are_escaped() {
        assert_eq!(like_pattern("50%_a\\"), "%50\\%\\_a\\\\%");
    }

    #[test]
    fn text_is_trimmed_and_limited() {
        assert_eq!(required("Name", "  HQ ", 5).unwrap(), "HQ");
        assert!(required("Name", "   ", 5).is_err());
        assert!(limited("Name", "éééééé", 5).is_err());
        assert!(limited("Name", "ééééé", 5).is_ok());
    }
}
