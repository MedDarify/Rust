use std::collections::HashMap;
use std::fmt;

use comfy_table::modifiers::UTF8_ROUND_CORNERS;
use comfy_table::presets::{UTF8_FULL, UTF8_FULL_CONDENSED};
use comfy_table::{Attribute, Cell, CellAlignment, Color, Table};
use console::{style, Term};
use dialoguer::theme::ColorfulTheme;
use dialoguer::{Input, MultiSelect, Select};

// ───────────────────────── Domain Models (ID-linked) ─────────────────────────

#[derive(Debug, Clone)]
struct Permission {
    id: u32,
    name: String,
    description: String,
}

#[derive(Debug, Clone)]
struct Role {
    id: u32,
    name: String,
    description: String,
}

#[derive(Debug, Clone)]
struct Department {
    id: u32,
    name: String,
    description: String,
    building_id: u32,
    admin_id: Option<u32>,
    manager_id: Option<u32>,
    product_owner_id: Option<u32>,
    role_ids: Vec<u32>,
    employee_ids: Vec<u32>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TaskStatus {
    Todo,
    InProgress,
    Done,
}

impl TaskStatus {
    const ALL: [TaskStatus; 3] = [TaskStatus::Todo, TaskStatus::InProgress, TaskStatus::Done];

    fn label(self) -> &'static str {
        match self {
            TaskStatus::Todo => "TODO",
            TaskStatus::InProgress => "IN PROGRESS",
            TaskStatus::Done => "DONE",
        }
    }

    fn color(self) -> Color {
        match self {
            TaskStatus::Todo => Color::Yellow,
            TaskStatus::InProgress => Color::Cyan,
            TaskStatus::Done => Color::Green,
        }
    }
}

impl fmt::Display for TaskStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.label())
    }
}

#[derive(Debug, Clone)]
struct Task {
    id: u32,
    title: String,
    description: String,
    status: TaskStatus,
    assigned_by: u32,
    assigned_to: u32,
}

#[derive(Debug, Clone)]
struct Employee {
    id: u32,
    firstname: String,
    lastname: String,
    username: String,
    password: String,
    email: String,
    phone: String,
    age: u32,
    salary: f64,
    role_ids: Vec<u32>,
    task_ids: Vec<u32>,
    permission_ids: Vec<u32>,
    department_id: u32,
    building_id: u32,
}

impl Employee {
    fn full_name(&self) -> String {
        format!("{} {}", self.firstname, self.lastname)
    }
}

#[derive(Debug, Clone)]
struct Building {
    id: u32,
    name: String,
    address: String,
    department_ids: Vec<u32>,
    employee_ids: Vec<u32>,
}

#[derive(Debug, Clone)]
struct Company {
    id: u32,
    name: String,
    description: String,
    employee_ids: Vec<u32>,
    building_ids: Vec<u32>,
}

// ───────────────────────── System Store ─────────────────────────

struct CompanySystem {
    company: Company,
    buildings: HashMap<u32, Building>,
    departments: HashMap<u32, Department>,
    roles: HashMap<u32, Role>,
    permissions: HashMap<u32, Permission>,
    employees: HashMap<u32, Employee>,
    tasks: HashMap<u32, Task>,
    next_id: u32,
}

impl CompanySystem {
    fn new(name: String, description: String) -> Self {
        let mut sys = Self {
            company: Company {
                id: 1,
                name,
                description,
                employee_ids: Vec::new(),
                building_ids: Vec::new(),
            },
            buildings: HashMap::new(),
            departments: HashMap::new(),
            roles: HashMap::new(),
            permissions: HashMap::new(),
            employees: HashMap::new(),
            tasks: HashMap::new(),
            next_id: 1,
        };
        sys.seed_mock_data();
        sys
    }

    fn alloc_id(&mut self) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        id
    }

    fn seed_mock_data(&mut self) {
        // Roles
        let r_dev = self.create_role("Developer".into(), "Builds and maintains software".into());
        let r_lead = self.create_role("Tech Lead".into(), "Guides technical architecture".into());
        let r_mgr = self.create_role("Manager".into(), "Manages department operations".into());
        let r_po = self.create_role("Product Owner".into(), "Defines product roadmap".into());

        // Permissions
        let p_read = self.create_permission("READ_TASKS".into(), "View assigned tasks".into());
        let p_assign = self.create_permission("ASSIGN_TASKS".into(), "Create and assign workload".into());
        let p_manage = self.create_permission("MANAGE_DEPT".into(), "Administer department".into());

        // Buildings
        let b_hq = self.create_building("HQ Tower".into(), "100 Innovation Blvd".into());
        let b_tech = self.create_building("Tech Campus".into(), "42 Silicon Ave".into());

        // Departments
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

        // Employees
        let e_alice = self.hire_employee(
            "Alice".into(),
            "Martin".into(),
            "amartin".into(),
            "pass123".into(),
            "alice@company.com".into(),
            "+1-555-0101".into(),
            34,
            8200.0,
            b_hq,
            d_eng,
            vec![r_lead, r_mgr],
            vec![p_read, p_assign, p_manage],
        );
        let e_bob = self.hire_employee(
            "Bob".into(),
            "Chen".into(),
            "bchen".into(),
            "pass123".into(),
            "bob@company.com".into(),
            "+1-555-0102".into(),
            28,
            5600.0,
            b_hq,
            d_eng,
            vec![r_dev],
            vec![p_read],
        );
        let e_clara = self.hire_employee(
            "Clara".into(),
            "Silva".into(),
            "csilva".into(),
            "pass123".into(),
            "clara@company.com".into(),
            "+1-555-0103".into(),
            31,
            6400.0,
            b_hq,
            d_ops,
            vec![r_mgr],
            vec![p_read, p_assign, p_manage],
        );
        let e_david = self.hire_employee(
            "David".into(),
            "Ross".into(),
            "dross".into(),
            "pass123".into(),
            "david@company.com".into(),
            "+1-555-0104".into(),
            29,
            6100.0,
            b_tech,
            d_prod,
            vec![r_po],
            vec![p_read, p_assign],
        );
        let e_sara = self.hire_employee(
            "Sara".into(),
            "Khoury".into(),
            "skhoury".into(),
            "pass123".into(),
            "sara@company.com".into(),
            "+1-555-0105".into(),
            26,
            5200.0,
            b_tech,
            d_prod,
            vec![r_dev],
            vec![p_read],
        );

        // Department Leaders
        self.assign_department_leaders(d_eng, Some(e_alice), Some(e_alice), Some(e_david));
        self.assign_department_leaders(d_ops, Some(e_clara), Some(e_clara), None);
        self.assign_department_leaders(d_prod, Some(e_david), Some(e_david), Some(e_david));

        // Tasks
        let t1 = self.create_task(
            "Build Rust REST API".into(),
            "Implement Axum endpoints for employee management".into(),
            e_alice,
            e_bob,
        );
        if let Some(t) = self.tasks.get_mut(&t1) {
            t.status = TaskStatus::InProgress;
        }

        let t2 = self.create_task(
            "Setup CI/CD Pipeline".into(),
            "Configure automated builds and container deployments".into(),
            e_clara,
            e_clara,
        );
        if let Some(t) = self.tasks.get_mut(&t2) {
            t.status = TaskStatus::Done;
        }

        self.create_task(
            "Design Onboarding Flow".into(),
            "Create wireframes for new employee portal".into(),
            e_david,
            e_sara,
        );
    }

    fn create_building(&mut self, name: String, address: String) -> u32 {
        let id = self.alloc_id();
        self.buildings.insert(
            id,
            Building {
                id,
                name,
                address,
                department_ids: Vec::new(),
                employee_ids: Vec::new(),
            },
        );
        self.company.building_ids.push(id);
        id
    }

    fn create_department(&mut self, building_id: u32, name: String, description: String) -> u32 {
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
                role_ids: Vec::new(),
                employee_ids: Vec::new(),
            },
        );
        if let Some(b) = self.buildings.get_mut(&building_id) {
            b.department_ids.push(id);
        }
        id
    }

    fn create_role(&mut self, name: String, description: String) -> u32 {
        let id = self.alloc_id();
        self.roles.insert(id, Role { id, name, description });
        id
    }

    fn create_permission(&mut self, name: String, description: String) -> u32 {
        let id = self.alloc_id();
        self.permissions.insert(id, Permission { id, name, description });
        id
    }

    #[allow(clippy::too_many_arguments)]
    fn hire_employee(
        &mut self,
        firstname: String,
        lastname: String,
        username: String,
        password: String,
        email: String,
        phone: String,
        age: u32,
        salary: f64,
        building_id: u32,
        department_id: u32,
        role_ids: Vec<u32>,
        permission_ids: Vec<u32>,
    ) -> u32 {
        let id = self.alloc_id();
        let emp = Employee {
            id,
            firstname,
            lastname,
            username,
            password,
            email,
            phone,
            age,
            salary,
            role_ids: role_ids.clone(),
            task_ids: Vec::new(),
            permission_ids,
            department_id,
            building_id,
        };
        self.employees.insert(id, emp);
        self.company.employee_ids.push(id);

        if let Some(b) = self.buildings.get_mut(&building_id) {
            b.employee_ids.push(id);
        }
        if let Some(d) = self.departments.get_mut(&department_id) {
            d.employee_ids.push(id);
            for r in role_ids {
                if !d.role_ids.contains(&r) {
                    d.role_ids.push(r);
                }
            }
        }
        id
    }

    fn assign_department_leaders(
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

    fn create_task(
        &mut self,
        title: String,
        description: String,
        assigned_by: u32,
        assigned_to: u32,
    ) -> u32 {
        let id = self.alloc_id();
        let task = Task {
            id,
            title,
            description,
            status: TaskStatus::Todo,
            assigned_by,
            assigned_to,
        };
        self.tasks.insert(id, task);
        if let Some(emp) = self.employees.get_mut(&assigned_to) {
            emp.task_ids.push(id);
        }
        id
    }

    fn employee_name(&self, id: u32) -> String {
        self.employees
            .get(&id)
            .map(|e| format!("#{} {}", e.id, e.full_name()))
            .unwrap_or_else(|| "Unassigned".into())
    }

    fn opt_employee_name(&self, id: Option<u32>) -> String {
        id.map(|eid| self.employee_name(eid))
            .unwrap_or_else(|| "-".into())
    }

    fn employee_roles_str(&self, emp: &Employee) -> String {
        if emp.role_ids.is_empty() {
            return "-".into();
        }
        emp.role_ids
            .iter()
            .filter_map(|rid| self.roles.get(rid).map(|r| r.name.as_str()))
            .collect::<Vec<_>>()
            .join(", ")
    }
}

// ───────────────────────── Menu Actions ─────────────────────────

#[derive(Clone, Copy)]
enum Action {
    AddBuilding,
    AddDepartment,
    AddRoleOrPerm,
    HireEmployee,
    SetDeptLeaders,
    AssignTask,
    UpdateTaskStatus,
    ShowAllBuildings,
    ShowAllDepartments,
    ShowAllUsers,
    ShowUsersByBuilding,
    ShowUsersByDepartment,
    ViewDashboard,
    Exit,
}

impl Action {
    const ALL: [Action; 14] = [
        Action::AddBuilding,
        Action::AddDepartment,
        Action::AddRoleOrPerm,
        Action::HireEmployee,
        Action::SetDeptLeaders,
        Action::AssignTask,
        Action::UpdateTaskStatus,
        Action::ShowAllBuildings,
        Action::ShowAllDepartments,
        Action::ShowAllUsers,
        Action::ShowUsersByBuilding,
        Action::ShowUsersByDepartment,
        Action::ViewDashboard,
        Action::Exit,
    ];

    fn label(self) -> &'static str {
        match self {
            Action::AddBuilding => "🏢   1. Create Building",
            Action::AddDepartment => "🏛️    2. Create Department",
            Action::AddRoleOrPerm => "🔑   3. Create Role / Permission",
            Action::HireEmployee => "👤   4. Hire Employee",
            Action::SetDeptLeaders => "⭐   5. Assign Department Leaders",
            Action::AssignTask => "📋   6. Create & Assign Workload (Task)",
            Action::UpdateTaskStatus => "🔄   7. Update Task Status",
            Action::ShowAllBuildings => "🏗️    8. Show All Buildings",
            Action::ShowAllDepartments => "🗂️    9. Show All Departments",
            Action::ShowAllUsers => "👥  10. Show All Users (Employees)",
            Action::ShowUsersByBuilding => "📍  11. Show Users of Specific Building",
            Action::ShowUsersByDepartment => "🔎  12. Show Users of Specific Department",
            Action::ViewDashboard => "📊  13. Company & Workload Overview",
            Action::Exit => "🚪  14. Exit",
        }
    }
}

// ───────────────────────── Rendering & Prompts ─────────────────────────

fn print_banner() {
    let banner = r#"
      ____                                          ____            _                 
     / ___|___  _ __ ___  _ __   __ _ _ __  _   _  / ___| _   _ ___| |_ ___ _ __ ___  
    | |   / _ \| '_ ` _ \| '_ \ / _` | '_ \| | | | \___ \| | | / __| __/ _ \ '_ ` _ \ 
    | |__| (_) | | | | | | |_) | (_| | | | | |_| |  ___) | |_| \__ \ ||  __/ | | | | |
     \____\___/|_| |_| |_| .__/ \__,_|_| |_|\__, | |____/ \__, |___/\__\___|_| |_| |_|
                         |_|                |___/         |___/                       
    "#;
    println!("{}", style(banner).cyan().bold());
}

fn print_header(sys: &CompanySystem) {
    let mut table = Table::new();
    table.load_preset(UTF8_FULL).apply_modifier(UTF8_ROUND_CORNERS);
    table.add_row(vec![
        Cell::new(format!("🏢 {}", sys.company.name))
            .add_attribute(Attribute::Bold)
            .fg(Color::White),
        Cell::new(&sys.company.description)
            .fg(Color::DarkGrey)
            .set_alignment(CellAlignment::Right),
    ]);
    table.add_row(vec![
        Cell::new(format!(
            "Buildings: {}  |  Departments: {}  |  Users: {}",
            sys.buildings.len(),
            sys.departments.len(),
            sys.employees.len()
        ))
        .fg(Color::Cyan),
        Cell::new(format!("Active Tasks: {}", sys.tasks.len()))
            .add_attribute(Attribute::Bold)
            .fg(Color::Green)
            .set_alignment(CellAlignment::Right),
    ]);
    println!("{table}\n");
}

fn ok(msg: &str) {
    println!("  {} {}", style("✔").green().bold(), style(msg).green());
}

fn err(msg: &str) {
    println!("  {} {}", style("✖").red().bold(), style(msg).red());
}

fn header_cell(text: &str) -> Cell {
    Cell::new(text)
        .add_attribute(Attribute::Bold)
        .fg(Color::Cyan)
}

fn prompt_text(label: &str) -> dialoguer::Result<String> {
    let theme = ColorfulTheme::default();
    let val: String = Input::with_theme(&theme)
        .with_prompt(label)
        .validate_with(|v: &String| -> Result<(), &'static str> {
            if v.trim().is_empty() {
                Err("Field cannot be empty")
            } else {
                Ok(())
            }
        })
        .interact_text()?;
    Ok(val.trim().to_string())
}

fn select_building(sys: &CompanySystem, prompt: &str) -> dialoguer::Result<Option<u32>> {
    let mut list: Vec<&Building> = sys.buildings.values().collect();
    list.sort_by_key(|b| b.id);
    if list.is_empty() {
        err("No buildings available.");
        return Ok(None);
    }
    let items: Vec<String> = list
        .iter()
        .map(|b| {
            format!(
                "#{} {} ({} — {} users)",
                b.id,
                b.name,
                b.address,
                b.employee_ids.len()
            )
        })
        .collect();
    let idx = Select::with_theme(&ColorfulTheme::default())
        .with_prompt(prompt)
        .items(&items)
        .default(0)
        .interact()?;
    Ok(Some(list[idx].id))
}

fn select_department(
    sys: &CompanySystem,
    building_id: Option<u32>,
    prompt: &str,
) -> dialoguer::Result<Option<u32>> {
    let mut list: Vec<&Department> = sys
        .departments
        .values()
        .filter(|d| building_id.map_or(true, |bid| d.building_id == bid))
        .collect();
    list.sort_by_key(|d| d.id);
    if list.is_empty() {
        err("No departments found.");
        return Ok(None);
    }
    let items: Vec<String> = list
        .iter()
        .map(|d| {
            let b_name = sys
                .buildings
                .get(&d.building_id)
                .map_or("-", |b| b.name.as_str());
            format!(
                "#{} {} [{}] ({} users)",
                d.id,
                d.name,
                b_name,
                d.employee_ids.len()
            )
        })
        .collect();
    let idx = Select::with_theme(&ColorfulTheme::default())
        .with_prompt(prompt)
        .items(&items)
        .default(0)
        .interact()?;
    Ok(Some(list[idx].id))
}

fn select_employee(sys: &CompanySystem, prompt: &str) -> dialoguer::Result<Option<u32>> {
    let mut list: Vec<&Employee> = sys.employees.values().collect();
    list.sort_by_key(|e| e.id);
    if list.is_empty() {
        err("No employees hired yet.");
        return Ok(None);
    }
    let items: Vec<String> = list
        .iter()
        .map(|e| format!("#{} {} (@{})", e.id, e.full_name(), e.username))
        .collect();
    let idx = Select::with_theme(&ColorfulTheme::default())
        .with_prompt(prompt)
        .items(&items)
        .default(0)
        .interact()?;
    Ok(Some(list[idx].id))
}

fn render_employees_table(sys: &CompanySystem, mut emps: Vec<&Employee>) {
    if emps.is_empty() {
        println!("  {}", style("No users found for this selection.").dim());
        return;
    }
    emps.sort_by_key(|e| e.id);

    let mut table = Table::new();
    table
        .load_preset(UTF8_FULL_CONDENSED)
        .apply_modifier(UTF8_ROUND_CORNERS);
    table.set_header(vec![
        header_cell("ID"),
        header_cell("Full Name"),
        header_cell("Username"),
        header_cell("Email"),
        header_cell("Department"),
        header_cell("Building"),
        header_cell("Roles"),
        header_cell("Salary").set_alignment(CellAlignment::Right),
        header_cell("Tasks").set_alignment(CellAlignment::Right),
    ]);

    for e in emps {
        let dept = sys
            .departments
            .get(&e.department_id)
            .map_or("-", |d| d.name.as_str());
        let bld = sys
            .buildings
            .get(&e.building_id)
            .map_or("-", |b| b.name.as_str());

        table.add_row(vec![
            Cell::new(format!("#{}", e.id)).fg(Color::Cyan),
            Cell::new(e.full_name()).add_attribute(Attribute::Bold),
            Cell::new(format!("@{}", e.username)).fg(Color::DarkGrey),
            Cell::new(&e.email),
            Cell::new(dept),
            Cell::new(bld),
            Cell::new(sys.employee_roles_str(e)).fg(Color::Yellow),
            Cell::new(format!("${:.2}", e.salary))
                .fg(Color::Green)
                .set_alignment(CellAlignment::Right),
            Cell::new(e.task_ids.len()).set_alignment(CellAlignment::Right),
        ]);
    }
    println!("{table}");
}

// ───────────────────────── Handlers ─────────────────────────

fn handle_add_building(sys: &mut CompanySystem) -> dialoguer::Result<()> {
    let name = prompt_text("Building name")?;
    let address = prompt_text("Building address")?;
    let id = sys.create_building(name.clone(), address);
    ok(&format!("Building #{id} '{name}' created."));
    Ok(())
}

fn handle_add_department(sys: &mut CompanySystem) -> dialoguer::Result<()> {
    let Some(building_id) = select_building(sys, "Select building for department")? else {
        return Ok(());
    };
    let name = prompt_text("Department name")?;
    let description = prompt_text("Department description")?;
    let id = sys.create_department(building_id, name.clone(), description);
    ok(&format!("Department #{id} '{name}' created."));
    Ok(())
}

fn handle_add_role_or_perm(sys: &mut CompanySystem) -> dialoguer::Result<()> {
    let kind = Select::with_theme(&ColorfulTheme::default())
        .with_prompt("What do you want to create?")
        .items(&["Role", "Permission"])
        .default(0)
        .interact()?;
    let name = prompt_text("Name")?;
    let desc = prompt_text("Description")?;
    if kind == 0 {
        let id = sys.create_role(name.clone(), desc);
        ok(&format!("Role #{id} '{name}' added."));
    } else {
        let id = sys.create_permission(name.clone(), desc);
        ok(&format!("Permission #{id} '{name}' added."));
    }
    Ok(())
}

fn handle_hire_employee(sys: &mut CompanySystem) -> dialoguer::Result<()> {
    let Some(building_id) = select_building(sys, "Assign Building")? else {
        return Ok(());
    };
    let Some(dept_id) = select_department(sys, Some(building_id), "Assign Department")? else {
        return Ok(());
    };

    let firstname = prompt_text("First name")?;
    let lastname = prompt_text("Last name")?;
    let username = prompt_text("Username")?;
    let password = prompt_text("Password")?;
    let email = prompt_text("Email")?;
    let phone = prompt_text("Phone")?;
    let age: u32 = Input::with_theme(&ColorfulTheme::default())
        .with_prompt("Age")
        .default(25)
        .interact_text()?;
    let salary: f64 = Input::with_theme(&ColorfulTheme::default())
        .with_prompt("Salary ($)")
        .default(4000.0)
        .interact_text()?;

    let mut roles: Vec<&Role> = sys.roles.values().collect();
    roles.sort_by_key(|r| r.id);
    let role_labels: Vec<String> = roles.iter().map(|r| r.name.clone()).collect();
    let picked_roles = MultiSelect::with_theme(&ColorfulTheme::default())
        .with_prompt("Select Roles (Space to toggle, Enter to confirm)")
        .items(&role_labels)
        .interact()?;
    let role_ids: Vec<u32> = picked_roles.iter().map(|&i| roles[i].id).collect();

    let mut perms: Vec<&Permission> = sys.permissions.values().collect();
    perms.sort_by_key(|p| p.id);
    let perm_labels: Vec<String> = perms.iter().map(|p| p.name.clone()).collect();
    let picked_perms = MultiSelect::with_theme(&ColorfulTheme::default())
        .with_prompt("Select Permissions (Space to toggle, Enter to confirm)")
        .items(&perm_labels)
        .interact()?;
    let permission_ids: Vec<u32> = picked_perms.iter().map(|&i| perms[i].id).collect();

    let id = sys.hire_employee(
        firstname.clone(),
        lastname.clone(),
        username,
        password,
        email,
        phone,
        age,
        salary,
        building_id,
        dept_id,
        role_ids,
        permission_ids,
    );
    ok(&format!("Hired Employee #{id} {firstname} {lastname}."));
    Ok(())
}

fn handle_set_dept_leaders(sys: &mut CompanySystem) -> dialoguer::Result<()> {
    let Some(dept_id) = select_department(sys, None, "Select Department")? else {
        return Ok(());
    };
    let Some(admin_id) = select_employee(sys, "Select Department Admin")? else {
        return Ok(());
    };
    let Some(manager_id) = select_employee(sys, "Select Department Manager")? else {
        return Ok(());
    };
    let Some(po_id) = select_employee(sys, "Select Product Owner")? else {
        return Ok(());
    };
    sys.assign_department_leaders(dept_id, Some(admin_id), Some(manager_id), Some(po_id));
    ok("Department leadership updated.");
    Ok(())
}

fn handle_assign_task(sys: &mut CompanySystem) -> dialoguer::Result<()> {
    if sys.employees.is_empty() {
        err("Hire at least one employee before assigning tasks.");
        return Ok(());
    }
    let title = prompt_text("Task title")?;
    let description = prompt_text("Task description")?;
    let Some(assigned_by) = select_employee(sys, "Assigned By")? else {
        return Ok(());
    };
    let Some(assigned_to) = select_employee(sys, "Assigned To")? else {
        return Ok(());
    };
    let id = sys.create_task(title.clone(), description, assigned_by, assigned_to);
    ok(&format!(
        "Task #{id} '{title}' assigned to {}.",
        sys.employee_name(assigned_to)
    ));
    Ok(())
}

fn handle_update_task_status(sys: &mut CompanySystem) -> dialoguer::Result<()> {
    let mut tasks: Vec<&Task> = sys.tasks.values().collect();
    tasks.sort_by_key(|t| t.id);
    if tasks.is_empty() {
        err("No tasks created yet.");
        return Ok(());
    }
    let items: Vec<String> = tasks
        .iter()
        .map(|t| format!("#{} [{}] {}", t.id, t.status, t.title))
        .collect();
    let idx = Select::with_theme(&ColorfulTheme::default())
        .with_prompt("Select task")
        .items(&items)
        .default(0)
        .interact()?;
    let task_id = tasks[idx].id;

    let statuses: Vec<&str> = TaskStatus::ALL.iter().map(|s| s.label()).collect();
    let s_idx = Select::with_theme(&ColorfulTheme::default())
        .with_prompt("New status")
        .items(&statuses)
        .default(1)
        .interact()?;

    if let Some(t) = sys.tasks.get_mut(&task_id) {
        t.status = TaskStatus::ALL[s_idx];
        ok(&format!("Task #{task_id} updated to {}.", t.status));
    }
    Ok(())
}

fn handle_show_all_buildings(sys: &CompanySystem) {
    println!(
        "\n{}",
        style(format!("▸ ALL BUILDINGS ({})", sys.buildings.len()))
            .magenta()
            .bold()
    );
    let mut buildings: Vec<&Building> = sys.buildings.values().collect();
    buildings.sort_by_key(|b| b.id);

    if buildings.is_empty() {
        println!("  {}", style("No buildings created yet.").dim());
        return;
    }

    let mut table = Table::new();
    table
        .load_preset(UTF8_FULL_CONDENSED)
        .apply_modifier(UTF8_ROUND_CORNERS);
    table.set_header(vec![
        header_cell("ID"),
        header_cell("Building Name"),
        header_cell("Address"),
        header_cell("Departments").set_alignment(CellAlignment::Right),
        header_cell("Users").set_alignment(CellAlignment::Right),
    ]);

    for b in buildings {
        table.add_row(vec![
            Cell::new(format!("#{}", b.id)).fg(Color::Cyan),
            Cell::new(&b.name).add_attribute(Attribute::Bold),
            Cell::new(&b.address),
            Cell::new(b.department_ids.len()).set_alignment(CellAlignment::Right),
            Cell::new(b.employee_ids.len())
                .fg(Color::Green)
                .set_alignment(CellAlignment::Right),
        ]);
    }
    println!("{table}");
}

fn handle_show_all_departments(sys: &CompanySystem) {
    println!(
        "\n{}",
        style(format!("▸ ALL DEPARTMENTS ({})", sys.departments.len()))
            .magenta()
            .bold()
    );
    let mut depts: Vec<&Department> = sys.departments.values().collect();
    depts.sort_by_key(|d| d.id);

    if depts.is_empty() {
        println!("  {}", style("No departments created yet.").dim());
        return;
    }

    let mut table = Table::new();
    table
        .load_preset(UTF8_FULL_CONDENSED)
        .apply_modifier(UTF8_ROUND_CORNERS);
    table.set_header(vec![
        header_cell("ID"),
        header_cell("Department"),
        header_cell("Building"),
        header_cell("Admin"),
        header_cell("Manager"),
        header_cell("Product Owner"),
        header_cell("Users").set_alignment(CellAlignment::Right),
    ]);

    for d in depts {
        let bld = sys
            .buildings
            .get(&d.building_id)
            .map_or("-", |b| b.name.as_str());
        table.add_row(vec![
            Cell::new(format!("#{}", d.id)).fg(Color::Cyan),
            Cell::new(&d.name).add_attribute(Attribute::Bold),
            Cell::new(bld),
            Cell::new(sys.opt_employee_name(d.admin_id)),
            Cell::new(sys.opt_employee_name(d.manager_id)),
            Cell::new(sys.opt_employee_name(d.product_owner_id)),
            Cell::new(d.employee_ids.len())
                .fg(Color::Green)
                .set_alignment(CellAlignment::Right),
        ]);
    }
    println!("{table}");
}

fn handle_show_all_users(sys: &CompanySystem) {
    println!(
        "\n{}",
        style(format!("▸ ALL USERS ({})", sys.employees.len()))
            .magenta()
            .bold()
    );
    let emps: Vec<&Employee> = sys.employees.values().collect();
    render_employees_table(sys, emps);
}

fn handle_show_users_by_building(sys: &CompanySystem) -> dialoguer::Result<()> {
    let Some(building_id) = select_building(sys, "Select Building to view its users")? else {
        return Ok(());
    };
    let b_name = sys
        .buildings
        .get(&building_id)
        .map_or("Unknown", |b| b.name.as_str());
    let emps: Vec<&Employee> = sys
        .employees
        .values()
        .filter(|e| e.building_id == building_id)
        .collect();

    println!(
        "\n{}",
        style(format!("▸ USERS IN BUILDING: {} ({})", b_name, emps.len()))
            .magenta()
            .bold()
    );
    render_employees_table(sys, emps);
    Ok(())
}

fn handle_show_users_by_department(sys: &CompanySystem) -> dialoguer::Result<()> {
    let Some(dept_id) = select_department(sys, None, "Select Department to view its users")? else {
        return Ok(());
    };
    let d_name = sys
        .departments
        .get(&dept_id)
        .map_or("Unknown", |d| d.name.as_str());
    let emps: Vec<&Employee> = sys
        .employees
        .values()
        .filter(|e| e.department_id == dept_id)
        .collect();

    println!(
        "\n{}",
        style(format!("▸ USERS IN DEPARTMENT: {} ({})", d_name, emps.len()))
            .magenta()
            .bold()
    );
    render_employees_table(sys, emps);
    Ok(())
}

fn handle_dashboard(sys: &CompanySystem) {
    handle_show_all_buildings(sys);
    handle_show_all_departments(sys);
    handle_show_all_users(sys);

    println!(
        "\n{}",
        style(format!("▸ WORKLOAD / TASKS ({})", sys.tasks.len()))
            .magenta()
            .bold()
    );
    let mut task_table = Table::new();
    task_table
        .load_preset(UTF8_FULL_CONDENSED)
        .apply_modifier(UTF8_ROUND_CORNERS);
    task_table.set_header(vec![
        header_cell("ID"),
        header_cell("Status"),
        header_cell("Title"),
        header_cell("Description"),
        header_cell("Assigned By"),
        header_cell("Assigned To"),
    ]);
    let mut tasks: Vec<&Task> = sys.tasks.values().collect();
    tasks.sort_by_key(|t| t.id);
    for t in tasks {
        task_table.add_row(vec![
            Cell::new(format!("#{}", t.id)).fg(Color::Cyan),
            Cell::new(t.status.label()).fg(t.status.color()),
            Cell::new(&t.title).add_attribute(Attribute::Bold),
            Cell::new(&t.description),
            Cell::new(sys.employee_name(t.assigned_by)),
            Cell::new(sys.employee_name(t.assigned_to)),
        ]);
    }
    println!("{task_table}");
}

// ───────────────────────── Entry Point ─────────────────────────

fn run() -> dialoguer::Result<()> {
    let term = Term::stdout();
    term.clear_screen()?;
    print_banner();

    println!(
        "{}",
        style("Step 1: Initialize your Company (or press Enter for default)")
            .yellow()
            .bold()
    );
    let company_name: String = Input::with_theme(&ColorfulTheme::default())
        .with_prompt("Company name")
        .default("Acme Technologies".into())
        .interact_text()?;
    let company_desc: String = Input::with_theme(&ColorfulTheme::default())
        .with_prompt("Company description")
        .default("Enterprise Cloud & Software Solutions".into())
        .interact_text()?;

    let mut sys = CompanySystem::new(company_name.trim().to_string(), company_desc.trim().to_string());
    let labels: Vec<&str> = Action::ALL.iter().map(|a| a.label()).collect();

    loop {
        term.clear_screen()?;
        print_banner();
        print_header(&sys);

        let choice = Select::with_theme(&ColorfulTheme::default())
            .with_prompt("Select workflow step")
            .items(&labels)
            .default(0)
            .interact()?;

        match Action::ALL[choice] {
            Action::AddBuilding => handle_add_building(&mut sys)?,
            Action::AddDepartment => handle_add_department(&mut sys)?,
            Action::AddRoleOrPerm => handle_add_role_or_perm(&mut sys)?,
            Action::HireEmployee => handle_hire_employee(&mut sys)?,
            Action::SetDeptLeaders => handle_set_dept_leaders(&mut sys)?,
            Action::AssignTask => handle_assign_task(&mut sys)?,
            Action::UpdateTaskStatus => handle_update_task_status(&mut sys)?,
            Action::ShowAllBuildings => handle_show_all_buildings(&sys),
            Action::ShowAllDepartments => handle_show_all_departments(&sys),
            Action::ShowAllUsers => handle_show_all_users(&sys),
            Action::ShowUsersByBuilding => handle_show_users_by_building(&sys)?,
            Action::ShowUsersByDepartment => handle_show_users_by_department(&sys)?,
            Action::ViewDashboard => handle_dashboard(&sys),
            Action::Exit => {
                println!("\n  {}\n", style("Goodbye!").cyan().bold());
                return Ok(());
            }
        }

        println!("\n  {}", style("Press any key to continue…").dim());
        let _ = term.read_key();
    }
}


fn main() {
    if let Err(e) = run() {
        eprintln!("\n  {} {e}", style("✖ Error:").red().bold());
        std::process::exit(1);
    }
}