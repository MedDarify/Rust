use std::collections::HashSet;

use uuid::Uuid;

use super::error::{AppError, AppResult};

/// Things a person can be allowed to do. Names match the `permissions` table.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Can {
    ReadTasks,
    AssignTasks,
    ManageDepartments,
    ManageCompany,
    ManageBuildings,
    ManagePeople,
    ManageSalaries,
    ManageRoles,
    ApproveLeave,
    ViewAnalytics,
    ViewActivity,
}

impl Can {
    pub fn name(self) -> &'static str {
        match self {
            Self::ReadTasks => "read_tasks",
            Self::AssignTasks => "assign_tasks",
            Self::ManageDepartments => "manage_dept",
            Self::ManageCompany => "manage_company",
            Self::ManageBuildings => "manage_buildings",
            Self::ManagePeople => "manage_people",
            Self::ManageSalaries => "manage_salaries",
            Self::ManageRoles => "manage_roles",
            Self::ApproveLeave => "approve_leave",
            Self::ViewAnalytics => "view_analytics",
            Self::ViewActivity => "view_activity",
        }
    }
}

pub const SUPER_ADMIN: &str = "super_admin";
pub const COMPANY_ADMIN: &str = "company_admin";
pub const EMPLOYEE: &str = "employee";

/// The signed-in person, read fresh from the database on every request, so a
/// changed role or a disabled account takes effect at once.
#[derive(Debug, Clone)]
pub struct CurrentUser {
    pub id: Uuid,
    pub company_id: Uuid,
    pub department_id: Uuid,
    pub name: String,
    pub roles: Vec<String>,
    pub permissions: HashSet<String>,
}

impl CurrentUser {
    /// Super admins work across every company; everyone else stays in their own.
    pub fn is_super(&self) -> bool {
        self.roles.iter().any(|role| role == SUPER_ADMIN)
    }

    pub fn can(&self, action: Can) -> bool {
        self.permissions.contains(action.name())
    }

    pub fn require(&self, action: Can) -> AppResult<()> {
        if self.can(action) {
            Ok(())
        } else {
            Err(AppError::Forbidden("Your role doesn't allow this."))
        }
    }

    pub fn require_super(&self) -> AppResult<()> {
        if self.is_super() {
            Ok(())
        } else {
            Err(AppError::Forbidden("Only a super admin can do this."))
        }
    }

    /// The company a query is limited to. `None` means "all companies" and is
    /// only possible for a super admin.
    pub fn scope(&self, requested: Option<Uuid>) -> Option<Uuid> {
        if self.is_super() {
            requested
        } else {
            Some(self.company_id)
        }
    }

    /// Rejects rows from another company as "not found", so ids can't be probed.
    pub fn require_company(&self, company_id: Uuid, what: &'static str) -> AppResult<()> {
        if self.is_super() || self.company_id == company_id {
            Ok(())
        } else {
            Err(AppError::NotFound(what))
        }
    }

    /// People may only hand out permissions they hold themselves.
    pub fn may_grant<'a>(&self, names: impl IntoIterator<Item = &'a str>) -> bool {
        names.into_iter().all(|name| self.permissions.contains(name))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn user(roles: &[&str], permissions: &[&str]) -> CurrentUser {
        CurrentUser {
            id: Uuid::new_v4(),
            company_id: Uuid::new_v4(),
            department_id: Uuid::new_v4(),
            name: "Test".into(),
            roles: roles.iter().map(|r| r.to_string()).collect(),
            permissions: permissions.iter().map(|p| p.to_string()).collect(),
        }
    }

    #[test]
    fn only_super_admins_choose_another_company() {
        let other = Uuid::new_v4();
        let admin = user(&[COMPANY_ADMIN], &[]);
        assert_eq!(admin.scope(Some(other)), Some(admin.company_id));
        assert_eq!(admin.scope(None), Some(admin.company_id));
        assert!(admin.require_company(other, "Building").is_err());

        let root = user(&[SUPER_ADMIN], &[]);
        assert_eq!(root.scope(Some(other)), Some(other));
        assert_eq!(root.scope(None), None);
        assert!(root.require_company(other, "Building").is_ok());
    }

    #[test]
    fn nobody_grants_what_they_do_not_have() {
        let lead = user(&["team_lead"], &["manage_roles", "read_tasks"]);
        assert!(lead.may_grant(["read_tasks"]));
        assert!(!lead.may_grant(["read_tasks", "manage_salaries"]));
    }
}
