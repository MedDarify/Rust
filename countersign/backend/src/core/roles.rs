//! Who may do what. Each role can do everything the one before it can.
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    /// Looks, changes nothing.
    Viewer,
    /// Signs slips and works with orders, products and customers.
    Approver,
    /// Also changes guardrails, channels, the team and keys.
    Admin,
    /// Also changes the plan and other owners.
    Owner,
}

impl Role {
    pub fn parse(s: &str) -> Option<Self> {
        Some(match s {
            "viewer" => Self::Viewer,
            "approver" => Self::Approver,
            "admin" => Self::Admin,
            "owner" => Self::Owner,
            _ => return None,
        })
    }
}

/// Seats that come with a plan.
pub fn seats(plan: &str) -> u64 {
    match plan {
        "starter" => 3,
        "growth" => 10,
        _ => 100,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roles_are_ordered() {
        assert!(Role::Viewer < Role::Approver && Role::Approver < Role::Admin && Role::Admin < Role::Owner);
        assert_eq!(Role::parse("root"), None);
    }
}
