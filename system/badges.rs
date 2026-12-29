//! Achievements worked out from the current data, so nothing extra is saved.

use crate::model::{CompanySystem, Employee, Priority, TaskStatus};

pub struct Badge {
    /// Also the file name of optional artwork: `badges/<key>.png`.
    pub key: &'static str,
    pub name: &'static str,
    pub how: &'static str,
    pub have: usize,
    pub need: usize,
}

impl Badge {
    pub fn earned(&self) -> bool {
        self.have >= self.need
    }
}

pub const KEYS: [&str; 6] =
    ["first-solve", "high-five", "hard-mode", "clean-slate", "delegator", "team-lead"];

pub fn badges_for(sys: &CompanySystem, emp: &Employee) -> [Badge; 6] {
    let mine = || emp.task_ids.iter().filter_map(|id| sys.tasks.get(id));
    let done = mine().filter(|t| t.status == TaskStatus::Done).count();
    let hard = mine()
        .filter(|t| t.status == TaskStatus::Done && t.priority == Priority::High)
        .count();
    let delegated = sys
        .tasks
        .values()
        .filter(|t| t.assigned_by == emp.id && t.assigned_to != emp.id)
        .count();
    let led = sys
        .departments
        .values()
        .filter(|d| [d.admin_id, d.manager_id, d.product_owner_id].contains(&Some(emp.id)))
        .count();

    let badge = |i: usize, name, how, have, need| Badge { key: KEYS[i], name, how, have, need };
    [
        badge(0, "First solve", "Finish a task", done, 1),
        badge(1, "High five", "Finish 5 tasks", done, 5),
        badge(2, "Hard mode", "Finish a high-priority task", hard, 1),
        // Having no tasks at all must not count as finishing them.
        badge(3, "Clean slate", "Finish every task you have", done, mine().count().max(1)),
        badge(4, "Delegator", "Assign 3 tasks to teammates", delegated, 3),
        badge(5, "Team lead", "Lead a department", led, 1),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn earned(sys: &CompanySystem, username: &str) -> Vec<&'static str> {
        let emp = sys.employees.values().find(|e| e.username == username).unwrap();
        badges_for(sys, emp).iter().filter(|b| b.earned()).map(|b| b.key).collect()
    }

    #[test]
    fn badges_follow_the_data() {
        let mut sys = CompanySystem::new("Acme".into(), "Test".into());
        sys.seed_mock_data();
        assert_eq!(earned(&sys, "csilva"), ["first-solve", "clean-slate", "team-lead"]);
        assert!(earned(&sys, "bchen").is_empty());

        let task = sys.tasks.values().find(|t| t.priority == Priority::High).unwrap().id;
        sys.set_task_status(task, TaskStatus::Done);
        assert_eq!(earned(&sys, "bchen"), ["first-solve", "hard-mode", "clean-slate"]);
        // Alice leads a department but has no tasks of her own.
        assert_eq!(earned(&sys, "amartin"), ["team-lead"]);
    }
}
