//! Domain models, the in-memory store, and saving/loading it as JSON.
//!
//! Records live in `BTreeMap`s keyed by ID. IDs only ever grow, so iterating a
//! map is already in creation order and nothing needs sorting before display.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::{fmt, fs, io};

use chrono::{Days, Local, NaiveDate};
use serde::{Deserialize, Serialize};

pub fn today() -> NaiveDate {
    Local::now().date_naive()
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Permission {
    pub id: u32,
    pub name: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Role {
    pub id: u32,
    pub name: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Department {
    pub id: u32,
    pub name: String,
    pub description: String,
    pub building_id: u32,
    pub admin_id: Option<u32>,
    pub manager_id: Option<u32>,
    pub product_owner_id: Option<u32>,
    /// Every role held by someone in the department.
    pub role_ids: BTreeSet<u32>,
    pub employee_ids: BTreeSet<u32>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TaskStatus {
    Todo,
    InProgress,
    Done,
}

impl TaskStatus {
    pub const ALL: [TaskStatus; 3] = [TaskStatus::Todo, TaskStatus::InProgress, TaskStatus::Done];

    pub fn label(self) -> &'static str {
        match self {
            TaskStatus::Todo => "TODO",
            TaskStatus::InProgress => "IN PROGRESS",
            TaskStatus::Done => "DONE",
        }
    }
}

impl fmt::Display for TaskStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.label())
    }
}

/// Declared most urgent first, so sorting puts high priority on top.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Priority {
    High,
    #[default]
    Medium,
    Low,
}

impl Priority {
    pub const ALL: [Priority; 3] = [Priority::High, Priority::Medium, Priority::Low];

    pub fn label(self) -> &'static str {
        match self {
            Priority::High => "High",
            Priority::Medium => "Medium",
            Priority::Low => "Low",
        }
    }
}

impl fmt::Display for Priority {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.label())
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Task {
    pub id: u32,
    pub title: String,
    pub description: String,
    pub status: TaskStatus,
    pub assigned_by: u32,
    pub assigned_to: u32,
    // Defaults let files saved before these fields existed still load.
    #[serde(default)]
    pub priority: Priority,
    #[serde(default)]
    pub due_date: Option<NaiveDate>,
}

impl Task {
    pub fn is_overdue(&self, today: NaiveDate) -> bool {
        self.status != TaskStatus::Done && self.due_date.is_some_and(|due| due < today)
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Employee {
    pub id: u32,
    pub firstname: String,
    pub lastname: String,
    pub username: String,
    /// Kept in memory only: plain-text passwords must never reach the save file.
    #[serde(skip)]
    #[allow(dead_code)]
    pub password: String,
    pub email: String,
    pub phone: String,
    pub age: u32,
    pub salary: f64,
    pub role_ids: Vec<u32>,
    pub task_ids: BTreeSet<u32>,
    pub permission_ids: Vec<u32>,
    pub department_id: u32,
    pub building_id: u32,
}

impl Employee {
    pub fn full_name(&self) -> String {
        format!("{} {}", self.firstname, self.lastname)
    }
}

/// Everything needed to hire someone. The building follows from the department.
pub struct NewEmployee {
    pub firstname: String,
    pub lastname: String,
    pub username: String,
    pub password: String,
    pub email: String,
    pub phone: String,
    pub age: u32,
    pub salary: f64,
    pub department_id: u32,
    pub role_ids: Vec<u32>,
    pub permission_ids: Vec<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Building {
    pub id: u32,
    pub name: String,
    pub address: String,
    pub department_ids: BTreeSet<u32>,
    pub employee_ids: BTreeSet<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Company {
    pub id: u32,
    pub name: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CompanySystem {
    pub company: Company,
    pub buildings: BTreeMap<u32, Building>,
    pub departments: BTreeMap<u32, Department>,
    pub roles: BTreeMap<u32, Role>,
    pub permissions: BTreeMap<u32, Permission>,
    pub employees: BTreeMap<u32, Employee>,
    pub tasks: BTreeMap<u32, Task>,
    next_id: u32,
}

impl CompanySystem {
    pub fn new(name: String, description: String) -> Self {
        Self {
            company: Company { id: 1, name, description },
            buildings: BTreeMap::new(),
            departments: BTreeMap::new(),
            roles: BTreeMap::new(),
            permissions: BTreeMap::new(),
            employees: BTreeMap::new(),
            tasks: BTreeMap::new(),
            next_id: 1,
        }
    }

    // ── Persistence ──

    /// Returns `None` when nothing has been saved yet.
    pub fn load(path: &Path) -> io::Result<Option<Self>> {
        match fs::read(path) {
            Ok(bytes) => Ok(Some(serde_json::from_slice(&bytes)?)),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e),
        }
    }

    /// Writes a temporary file and renames it, so a crash cannot leave a
    /// half-written save behind.
    pub fn save(&self, path: &Path) -> io::Result<()> {
        let tmp = path.with_extension("json.tmp");
        fs::write(&tmp, serde_json::to_vec_pretty(self)?)?;
        fs::rename(&tmp, path)
    }

    // ── Creating records ──

    fn alloc_id(&mut self) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        id
    }

    pub fn create_building(&mut self, name: String, address: String) -> u32 {
        let id = self.alloc_id();
        self.buildings.insert(
            id,
            Building {
                id,
                name,
                address,
                department_ids: BTreeSet::new(),
                employee_ids: BTreeSet::new(),
            },
        );
        id
    }

    pub fn create_department(&mut self, building_id: u32, name: String, description: String) -> u32 {
        let id = self.alloc_id();
        self.departments.insert(
            id,
            Department {
                id,
                name,
                description,
                building_id,
                admin_id: None,
                manager_id: None,
                product_owner_id: None,
                role_ids: BTreeSet::new(),
                employee_ids: BTreeSet::new(),
            },
        );
        if let Some(b) = self.buildings.get_mut(&building_id) {
            b.department_ids.insert(id);
        }
        id
    }

    pub fn create_role(&mut self, name: String, description: String) -> u32 {
        let id = self.alloc_id();
        self.roles.insert(id, Role { id, name, description });
        id
    }

    pub fn create_permission(&mut self, name: String, description: String) -> u32 {
        let id = self.alloc_id();
        self.permissions.insert(id, Permission { id, name, description });
        id
    }

    pub fn hire_employee(&mut self, new: NewEmployee) -> u32 {
        let id = self.alloc_id();
        let building_id = self.departments[&new.department_id].building_id;
        self.employees.insert(
            id,
            Employee {
                id,
                firstname: new.firstname,
                lastname: new.lastname,
                username: new.username,
                password: new.password,
                email: new.email,
                phone: new.phone,
                age: new.age,
                salary: new.salary,
                role_ids: new.role_ids,
                task_ids: BTreeSet::new(),
                permission_ids: new.permission_ids,
                department_id: new.department_id,
                building_id,
            },
        );
        self.link_employee(id, new.department_id, building_id);
        id
    }

    pub fn create_task(
        &mut self,
        title: String,
        description: String,
        assigned_by: u32,
        assigned_to: u32,
        priority: Priority,
        due_date: Option<NaiveDate>,
    ) -> u32 {
        let id = self.alloc_id();
        self.tasks.insert(
            id,
            Task {
                id,
                title,
                description,
                status: TaskStatus::Todo,
                assigned_by,
                assigned_to,
                priority,
                due_date,
            },
        );
        if let Some(emp) = self.employees.get_mut(&assigned_to) {
            emp.task_ids.insert(id);
        }
        id
    }

    // ── Changing records ──

    pub fn assign_department_leaders(
        &mut self,
        dept_id: u32,
        admin_id: Option<u32>,
        manager_id: Option<u32>,
        product_owner_id: Option<u32>,
    ) {
        if let Some(dept) = self.departments.get_mut(&dept_id) {
            dept.admin_id = admin_id;
            dept.manager_id = manager_id;
            dept.product_owner_id = product_owner_id;
        }
    }

    pub fn set_task_status(&mut self, task_id: u32, status: TaskStatus) {
        if let Some(task) = self.tasks.get_mut(&task_id) {
            task.status = status;
        }
    }

    pub fn set_task_schedule(&mut self, task_id: u32, priority: Priority, due: Option<NaiveDate>) {
        if let Some(task) = self.tasks.get_mut(&task_id) {
            task.priority = priority;
            task.due_date = due;
        }
    }

    pub fn reassign_task(&mut self, task_id: u32, to: u32) {
        let Some(task) = self.tasks.get_mut(&task_id) else { return };
        let from = std::mem::replace(&mut task.assigned_to, to);
        if let Some(emp) = self.employees.get_mut(&from) {
            emp.task_ids.remove(&task_id);
        }
        if let Some(emp) = self.employees.get_mut(&to) {
            emp.task_ids.insert(task_id);
        }
    }

    pub fn delete_task(&mut self, task_id: u32) {
        if let Some(task) = self.tasks.remove(&task_id) {
            if let Some(emp) = self.employees.get_mut(&task.assigned_to) {
                emp.task_ids.remove(&task_id);
            }
        }
    }

    pub fn transfer_employee(&mut self, id: u32, department_id: u32) {
        let building_id = self.departments[&department_id].building_id;
        self.unlink_employee(id);
        if let Some(emp) = self.employees.get_mut(&id) {
            emp.department_id = department_id;
            emp.building_id = building_id;
        }
        self.link_employee(id, department_id, building_id);
    }

    /// Removes someone, handing their tasks to `successor` and clearing any
    /// leadership seats they held.
    pub fn remove_employee(&mut self, id: u32, successor: Option<u32>) {
        self.unlink_employee(id);
        let Some(emp) = self.employees.remove(&id) else { return };
        for task_id in emp.task_ids {
            match successor {
                Some(to) => self.reassign_task(task_id, to),
                None => self.delete_task(task_id),
            }
        }
        for dept in self.departments.values_mut() {
            for seat in [&mut dept.admin_id, &mut dept.manager_id, &mut dept.product_owner_id] {
                if *seat == Some(id) {
                    *seat = None;
                }
            }
        }
        self.refresh_department_roles(emp.department_id);
    }

    fn link_employee(&mut self, id: u32, department_id: u32, building_id: u32) {
        if let Some(b) = self.buildings.get_mut(&building_id) {
            b.employee_ids.insert(id);
        }
        if let Some(d) = self.departments.get_mut(&department_id) {
            d.employee_ids.insert(id);
        }
        self.refresh_department_roles(department_id);
    }

    fn unlink_employee(&mut self, id: u32) {
        let Some(emp) = self.employees.get(&id) else { return };
        let (department_id, building_id) = (emp.department_id, emp.building_id);
        if let Some(b) = self.buildings.get_mut(&building_id) {
            b.employee_ids.remove(&id);
        }
        if let Some(d) = self.departments.get_mut(&department_id) {
            d.employee_ids.remove(&id);
        }
        self.refresh_department_roles(department_id);
    }

    fn refresh_department_roles(&mut self, department_id: u32) {
        if let Some(d) = self.departments.get_mut(&department_id) {
            d.role_ids = d
                .employee_ids
                .iter()
                .filter_map(|id| self.employees.get(id))
                .flat_map(|e| e.role_ids.iter().copied())
                .collect();
        }
    }

    // ── Queries ──

    pub fn employee_name(&self, id: u32) -> String {
        match self.employees.get(&id) {
            Some(e) => format!("#{} {}", e.id, e.full_name()),
            None => format!("#{id} (removed)"),
        }
    }

    pub fn opt_employee_name(&self, id: Option<u32>) -> String {
        id.map_or_else(|| "-".into(), |id| self.employee_name(id))
    }

    pub fn department_name(&self, id: u32) -> &str {
        self.departments.get(&id).map_or("-", |d| &d.name)
    }

    pub fn building_name(&self, id: u32) -> &str {
        self.buildings.get(&id).map_or("-", |b| &b.name)
    }

    pub fn role_names(&self, ids: impl IntoIterator<Item = u32>) -> String {
        join_or_dash(ids.into_iter().filter_map(|id| self.roles.get(&id).map(|r| r.name.as_str())))
    }

    pub fn permission_names(&self, ids: &[u32]) -> String {
        join_or_dash(ids.iter().filter_map(|id| self.permissions.get(id).map(|p| p.name.as_str())))
    }

    pub fn count_tasks(&self, status: TaskStatus) -> usize {
        self.tasks.values().filter(|t| t.status == status).count()
    }

    pub fn count_overdue(&self, today: NaiveDate) -> usize {
        self.tasks.values().filter(|t| t.is_overdue(today)).count()
    }

    /// Most pressing first: open before done, overdue first, then by priority
    /// and due date. Tasks without a due date come last within their priority.
    pub fn tasks_by_urgency(&self, today: NaiveDate) -> Vec<&Task> {
        let mut tasks: Vec<&Task> = self.tasks.values().collect();
        tasks.sort_by_key(|t| {
            (
                t.status == TaskStatus::Done,
                !t.is_overdue(today),
                t.priority,
                t.due_date.unwrap_or(NaiveDate::MAX),
            )
        });
        tasks
    }

    pub fn open_task_count(&self, emp: &Employee) -> usize {
        emp.task_ids
            .iter()
            .filter(|id| self.tasks.get(id).is_some_and(|t| t.status != TaskStatus::Done))
            .count()
    }

    pub fn username_taken(&self, username: &str) -> bool {
        self.employees.values().any(|e| e.username.eq_ignore_ascii_case(username))
    }

    /// Case-insensitive match on name, username, email, department and roles.
    pub fn search_employees(&self, query: &str) -> Vec<&Employee> {
        let query = query.trim().to_lowercase();
        self.employees
            .values()
            .filter(|e| {
                format!(
                    "{}\n{}\n{}\n{}\n{}",
                    e.full_name(),
                    e.username,
                    e.email,
                    self.department_name(e.department_id),
                    self.role_names(e.role_ids.iter().copied()),
                )
                .to_lowercase()
                .contains(&query)
            })
            .collect()
    }

    // ── Sample data ──

    pub fn seed_mock_data(&mut self) {
        let r_dev = self.create_role("Developer".into(), "Builds and maintains software".into());
        let r_lead = self.create_role("Tech Lead".into(), "Guides technical architecture".into());
        let r_mgr = self.create_role("Manager".into(), "Manages department operations".into());
        let r_po = self.create_role("Product Owner".into(), "Defines product roadmap".into());

        let p_read = self.create_permission("READ_TASKS".into(), "View assigned tasks".into());
        let p_assign =
            self.create_permission("ASSIGN_TASKS".into(), "Create and assign workload".into());
        let p_manage = self.create_permission("MANAGE_DEPT".into(), "Administer department".into());

        let b_hq = self.create_building("HQ Tower".into(), "100 Innovation Blvd".into());
        let b_tech = self.create_building("Tech Campus".into(), "42 Silicon Ave".into());

        let d_eng = self.create_department(
            b_hq,
            "Engineering".into(),
            "Core backend and platform systems".into(),
        );
        let d_ops = self.create_department(
            b_hq,
            "Operations".into(),
            "Infrastructure and reliability".into(),
        );
        let d_prod = self.create_department(
            b_tech,
            "Product & Design".into(),
            "UX research and product delivery".into(),
        );

        let mut hire = |first: &str, last: &str, user: &str, phone: &str, age, salary, dept, roles, perms| {
            self.hire_employee(NewEmployee {
                firstname: first.into(),
                lastname: last.into(),
                username: user.into(),
                password: "pass123".into(),
                email: format!("{}@company.com", first.to_lowercase()),
                phone: phone.into(),
                age,
                salary,
                department_id: dept,
                role_ids: roles,
                permission_ids: perms,
            })
        };
        let all = vec![p_read, p_assign, p_manage];
        let e_alice = hire("Alice", "Martin", "amartin", "+1-555-0101", 34, 8200.0, d_eng, vec![r_lead, r_mgr], all.clone());
        let e_bob = hire("Bob", "Chen", "bchen", "+1-555-0102", 28, 5600.0, d_eng, vec![r_dev], vec![p_read]);
        let e_clara = hire("Clara", "Silva", "csilva", "+1-555-0103", 31, 6400.0, d_ops, vec![r_mgr], all);
        let e_david = hire("David", "Ross", "dross", "+1-555-0104", 29, 6100.0, d_prod, vec![r_po], vec![p_read, p_assign]);
        let e_sara = hire("Sara", "Khoury", "skhoury", "+1-555-0105", 26, 5200.0, d_prod, vec![r_dev], vec![p_read]);

        self.assign_department_leaders(d_eng, Some(e_alice), Some(e_alice), Some(e_david));
        self.assign_department_leaders(d_ops, Some(e_clara), Some(e_clara), None);
        self.assign_department_leaders(d_prod, Some(e_david), Some(e_david), Some(e_david));

        let in_days = |days| today().checked_add_days(Days::new(days));
        let t1 = self.create_task(
            "Build Rust REST API".into(),
            "Implement Axum endpoints for employee management".into(),
            e_alice,
            e_bob,
            Priority::High,
            in_days(3),
        );
        self.set_task_status(t1, TaskStatus::InProgress);
        let t2 = self.create_task(
            "Setup CI/CD Pipeline".into(),
            "Configure automated builds and container deployments".into(),
            e_clara,
            e_clara,
            Priority::Medium,
            None,
        );
        self.set_task_status(t2, TaskStatus::Done);
        self.create_task(
            "Design Onboarding Flow".into(),
            "Create wireframes for new employee portal".into(),
            e_david,
            e_sara,
            Priority::Medium,
            in_days(10),
        );
    }
}

fn join_or_dash<'a>(names: impl Iterator<Item = &'a str>) -> String {
    let joined = names.collect::<Vec<_>>().join(", ");
    if joined.is_empty() {
        "-".into()
    } else {
        joined
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> CompanySystem {
        let mut sys = CompanySystem::new("Acme".into(), "Test".into());
        sys.seed_mock_data();
        sys
    }

    fn id_of(sys: &CompanySystem, username: &str) -> u32 {
        sys.employees.values().find(|e| e.username == username).unwrap().id
    }

    #[test]
    fn save_and_load_keeps_data_but_not_passwords() {
        let path = std::env::temp_dir().join(format!("company-test-{}.json", std::process::id()));
        let mut sys = sample();
        sys.save(&path).unwrap();
        let text = fs::read_to_string(&path).unwrap();
        let mut loaded = CompanySystem::load(&path).unwrap().unwrap();
        fs::remove_file(&path).unwrap();

        assert!(!text.contains("pass123"));
        assert_eq!(loaded.employees.len(), 5);
        // New IDs must continue after the saved ones.
        assert_eq!(
            loaded.create_role("x".into(), "x".into()),
            sys.create_role("x".into(), "x".into())
        );
    }

    #[test]
    fn missing_file_is_none_and_corrupt_file_is_an_error() {
        let path = std::env::temp_dir().join(format!("company-bad-{}.json", std::process::id()));
        assert!(CompanySystem::load(&path).unwrap().is_none());
        fs::write(&path, "{ nope").unwrap();
        let result = CompanySystem::load(&path);
        fs::remove_file(&path).unwrap();
        assert!(result.is_err());
    }

    #[test]
    fn transfer_moves_department_building_and_roles() {
        let mut sys = sample();
        let bob = id_of(&sys, "bchen");
        let old = sys.employees[&bob].department_id;
        let new = sys.employees[&id_of(&sys, "dross")].department_id;
        let dev_role = sys.employees[&bob].role_ids[0];
        sys.transfer_employee(bob, new);

        assert!(!sys.departments[&old].employee_ids.contains(&bob));
        assert!(!sys.departments[&old].role_ids.contains(&dev_role));
        assert!(sys.departments[&new].employee_ids.contains(&bob));
        let building = sys.departments[&new].building_id;
        assert_eq!(sys.employees[&bob].building_id, building);
        assert!(sys.buildings[&building].employee_ids.contains(&bob));
        assert_eq!(sys.buildings.values().filter(|b| b.employee_ids.contains(&bob)).count(), 1);
    }

    #[test]
    fn removal_hands_over_tasks_and_clears_leadership() {
        let mut sys = sample();
        let (clara, bob) = (id_of(&sys, "csilva"), id_of(&sys, "bchen"));
        sys.remove_employee(clara, Some(bob));

        assert!(!sys.employees.contains_key(&clara));
        assert!(sys.tasks.values().all(|t| t.assigned_to != clara));
        assert_eq!(sys.employees[&bob].task_ids.len(), 2);
        assert!(sys.departments.values().all(|d| d.manager_id != Some(clara)
            && d.admin_id != Some(clara)
            && !d.employee_ids.contains(&clara)));
    }

    #[test]
    fn done_tasks_are_not_open() {
        let sys = sample();
        assert_eq!(sys.open_task_count(&sys.employees[&id_of(&sys, "csilva")]), 0);
        assert_eq!(sys.open_task_count(&sys.employees[&id_of(&sys, "bchen")]), 1);
    }

    #[test]
    fn tasks_saved_before_schedules_existed_still_load() {
        let mut json = serde_json::to_value(sample()).unwrap();
        for task in json["tasks"].as_object_mut().unwrap().values_mut() {
            let task = task.as_object_mut().unwrap();
            task.remove("priority").unwrap();
            task.remove("due_date").unwrap();
        }
        let loaded: CompanySystem = serde_json::from_value(json).unwrap();
        assert!(loaded
            .tasks
            .values()
            .all(|t| t.priority == Priority::Medium && t.due_date.is_none()));
    }

    #[test]
    fn overdue_means_open_and_past_the_due_day() {
        let day = |d| NaiveDate::from_ymd_opt(2026, 5, d);
        let mut sys = CompanySystem::new("Acme".into(), "Test".into());
        let id = sys.create_task("t".into(), "".into(), 1, 1, Priority::Low, day(10));
        assert_eq!(sys.count_overdue(day(10).unwrap()), 0);
        assert_eq!(sys.count_overdue(day(11).unwrap()), 1);
        sys.set_task_status(id, TaskStatus::Done);
        assert_eq!(sys.count_overdue(day(11).unwrap()), 0);
    }

    #[test]
    fn urgency_order() {
        let day = |d| NaiveDate::from_ymd_opt(2026, 5, d);
        let mut sys = CompanySystem::new("Acme".into(), "Test".into());
        let mut add = |priority, due| sys.create_task("t".into(), "".into(), 1, 1, priority, due);
        let done = add(Priority::High, day(1));
        let high_undated = add(Priority::High, None);
        let high_later = add(Priority::High, day(20));
        let medium = add(Priority::Medium, day(12));
        let low_overdue = add(Priority::Low, day(9));
        sys.set_task_status(done, TaskStatus::Done);
        let order: Vec<u32> =
            sys.tasks_by_urgency(day(10).unwrap()).iter().map(|t| t.id).collect();
        assert_eq!(order, [low_overdue, high_later, high_undated, medium, done]);
    }

    #[test]
    fn search_matches_name_and_role_in_any_case() {
        let sys = sample();
        assert_eq!(sys.search_employees("ALICE m").len(), 1);
        assert_eq!(sys.search_employees("developer").len(), 2);
        assert!(sys.search_employees("zzz").is_empty());
    }
}
