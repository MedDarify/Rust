mod badges;
mod model;
mod ui;
mod web;

use std::path::{Path, PathBuf};

use comfy_table::modifiers::UTF8_ROUND_CORNERS;
use comfy_table::presets::UTF8_FULL;
use comfy_table::{Cell, Color};
use console::{style, Term};

use model::{today, CompanySystem, NewEmployee, Priority, TaskStatus};
use ui::{bold, err, head, id_cell, note, ok, right, title, Result};

const DEFAULT_DATA_FILE: &str = "company_data.json";

// ───────────────────────── Menus ─────────────────────────

#[derive(Clone, Copy)]
enum Action {
    HireEmployee,
    ShowPeople,
    SearchPeople,
    ShowProfile,
    TransferEmployee,
    RemoveEmployee,
    ShowBoard,
    AssignTask,
    UpdateTaskStatus,
    ScheduleTask,
    ReassignTask,
    DeleteTask,
    AddBuilding,
    AddDepartment,
    AddRole,
    AddPermission,
    SetDeptLeaders,
    ShowBuildings,
    ShowDepartments,
    ShowPeopleByBuilding,
    ShowPeopleByDepartment,
    Overview,
    Insights,
}

impl Action {
    fn label(self) -> &'static str {
        match self {
            Action::HireEmployee => "Hire employee",
            Action::ShowPeople => "Show everyone",
            Action::SearchPeople => "Search people",
            Action::ShowProfile => "View a profile",
            Action::TransferEmployee => "Transfer to another department",
            Action::RemoveEmployee => "Remove employee",
            Action::ShowBoard => "Task board",
            Action::AssignTask => "Create and assign task",
            Action::UpdateTaskStatus => "Update task status",
            Action::ScheduleTask => "Change priority or due date",
            Action::ReassignTask => "Reassign task",
            Action::DeleteTask => "Delete task",
            Action::AddBuilding => "Create building",
            Action::AddDepartment => "Create department",
            Action::AddRole => "Create role",
            Action::AddPermission => "Create permission",
            Action::SetDeptLeaders => "Assign department leaders",
            Action::ShowBuildings => "Show buildings",
            Action::ShowDepartments => "Show departments",
            Action::ShowPeopleByBuilding => "People in a building",
            Action::ShowPeopleByDepartment => "People in a department",
            Action::Overview => "Full overview",
            Action::Insights => "Insights: progress, payroll and workload",
        }
    }

    /// Returns whether anything changed and needs saving.
    fn run(self, sys: &mut CompanySystem) -> Result<bool> {
        match self {
            Action::HireEmployee => return hire_employee(sys),
            Action::TransferEmployee => return transfer_employee(sys),
            Action::RemoveEmployee => return remove_employee(sys),
            Action::AssignTask => return assign_task(sys),
            Action::UpdateTaskStatus => return update_task_status(sys),
            Action::ScheduleTask => return schedule_task(sys),
            Action::ReassignTask => return reassign_task(sys),
            Action::DeleteTask => return delete_task(sys),
            Action::AddBuilding => return add_building(sys),
            Action::AddDepartment => return add_department(sys),
            Action::AddRole => return add_role(sys),
            Action::AddPermission => return add_permission(sys),
            Action::SetDeptLeaders => return set_dept_leaders(sys),

            Action::ShowPeople => show_people(sys),
            Action::SearchPeople => search_people(sys)?,
            Action::ShowProfile => show_profile(sys)?,
            Action::ShowBoard => show_board(sys),
            Action::ShowBuildings => show_buildings(sys),
            Action::ShowDepartments => show_departments(sys),
            Action::ShowPeopleByBuilding => show_people_by_building(sys)?,
            Action::ShowPeopleByDepartment => show_people_by_department(sys)?,
            Action::Overview => {
                show_buildings(sys);
                show_departments(sys);
                show_people(sys);
                show_tasks(sys);
            }
            Action::Insights => show_insights(sys),
        }
        Ok(false)
    }
}

const SECTIONS: [(&str, &[Action]); 4] = [
    (
        "People",
        &[
            Action::ShowPeople,
            Action::SearchPeople,
            Action::ShowProfile,
            Action::HireEmployee,
            Action::TransferEmployee,
            Action::RemoveEmployee,
        ],
    ),
    (
        "Tasks",
        &[
            Action::ShowBoard,
            Action::AssignTask,
            Action::UpdateTaskStatus,
            Action::ScheduleTask,
            Action::ReassignTask,
            Action::DeleteTask,
        ],
    ),
    (
        "Structure",
        &[
            Action::ShowBuildings,
            Action::ShowDepartments,
            Action::ShowPeopleByBuilding,
            Action::ShowPeopleByDepartment,
            Action::AddBuilding,
            Action::AddDepartment,
            Action::AddRole,
            Action::AddPermission,
            Action::SetDeptLeaders,
        ],
    ),
    ("Reports", &[Action::Overview, Action::Insights]),
];

// ───────────────────────── People ─────────────────────────

fn hire_employee(sys: &mut CompanySystem) -> Result<bool> {
    let Some(department_id) = ui::pick_department(sys, "Department")? else {
        return Ok(false);
    };
    let firstname = ui::text("First name")?;
    let lastname = ui::text("Last name")?;
    let username = ui::text_where("Username", |v| match sys.username_taken(v) {
        true => Err("That username is already taken"),
        false => Ok(()),
    })?;
    let password = ui::password("Password")?;
    let email = ui::text_where("Email", |v| match v.split_once('@') {
        Some((name, domain)) if !name.is_empty() && domain.contains('.') => Ok(()),
        _ => Err("Enter an email like name@company.com"),
    })?;
    let phone = ui::text("Phone")?;
    let age = ui::age()?;
    let salary = ui::salary()?;

    let roles = sys.roles.values().map(|r| (r.id, r.name.clone())).collect();
    let Some(role_ids) = ui::pick_many("Roles", roles)? else {
        return Ok(false);
    };
    let permissions = sys.permissions.values().map(|p| (p.id, p.name.clone())).collect();
    let Some(permission_ids) = ui::pick_many("Permissions", permissions)? else {
        return Ok(false);
    };

    let id = sys.hire_employee(NewEmployee {
        firstname,
        lastname,
        username,
        password,
        email,
        phone,
        age,
        salary,
        department_id,
        role_ids,
        permission_ids,
    });
    ok(&format!("Hired {}.", sys.employee_name(id)));
    Ok(true)
}

fn transfer_employee(sys: &mut CompanySystem) -> Result<bool> {
    let Some(id) = ui::pick_employee(sys, "Who is moving?")? else {
        return Ok(false);
    };
    let Some(dept_id) = ui::pick_department(sys, "New department")? else {
        return Ok(false);
    };
    if sys.employees[&id].department_id == dept_id {
        note("They already work in that department.");
        return Ok(false);
    }
    sys.transfer_employee(id, dept_id);
    ok(&format!("{} moved to {}.", sys.employee_name(id), sys.department_name(dept_id)));
    Ok(true)
}

fn remove_employee(sys: &mut CompanySystem) -> Result<bool> {
    let Some(id) = ui::pick_employee(sys, "Who is leaving?")? else {
        return Ok(false);
    };
    let name = sys.employee_name(id);
    let task_count = sys.employees[&id].task_ids.len();
    let successor = if task_count > 0 {
        let prompt = format!("Who takes over their {task_count} task(s)?");
        let Some(to) = ui::pick_colleague(sys, &prompt, id)? else {
            return Ok(false);
        };
        Some(to)
    } else {
        None
    };
    if !ui::confirm(&format!("Remove {name}? This cannot be undone"))? {
        return Ok(false);
    }
    sys.remove_employee(id, successor);
    ok(&format!("{name} removed."));
    Ok(true)
}

fn show_people(sys: &CompanySystem) {
    title(&format!("PEOPLE ({})", sys.employees.len()));
    ui::employees_table(sys, sys.employees.values());
}

fn search_people(sys: &CompanySystem) -> Result<()> {
    let query = ui::text("Search by name, username, email, department or role")?;
    let found = sys.search_employees(&query);
    title(&format!("RESULTS FOR \"{query}\" ({})", found.len()));
    ui::employees_table(sys, found);
    Ok(())
}

fn show_profile(sys: &CompanySystem) -> Result<()> {
    let Some(id) = ui::pick_employee(sys, "Whose profile?")? else {
        return Ok(());
    };
    let e = &sys.employees[&id];
    let earned: Vec<&str> = badges::badges_for(sys, e)
        .iter()
        .filter(|b| b.earned())
        .map(|b| b.name)
        .collect();
    let badges = if earned.is_empty() { "-".into() } else { earned.join(", ") };
    title(&e.full_name().to_uppercase());
    let mut t = ui::table(vec![head("Field"), head("Value")]);
    for (field, value) in [
        ("Username", format!("@{}", e.username)),
        ("Email", e.email.clone()),
        ("Phone", e.phone.clone()),
        ("Age", e.age.to_string()),
        ("Salary", ui::money(e.salary)),
        ("Department", sys.department_name(e.department_id).to_string()),
        ("Building", sys.building_name(e.building_id).to_string()),
        ("Roles", sys.role_names(e.role_ids.iter().copied())),
        ("Permissions", sys.permission_names(&e.permission_ids)),
        ("Badges", badges),
    ] {
        t.add_row(vec![Cell::new(field).fg(Color::DarkGrey), Cell::new(value)]);
    }
    for task in e.task_ids.iter().filter_map(|id| sys.tasks.get(id)) {
        t.add_row(vec![
            Cell::new(task.status).fg(ui::status_color(task.status)),
            Cell::new(format!(
                "#{} {}\n{} priority  ·  {}",
                task.id,
                task.title,
                task.priority,
                ui::due_text(task, today())
            )),
        ]);
    }
    println!("{t}");
    Ok(())
}

// ───────────────────────── Tasks ─────────────────────────

fn assign_task(sys: &mut CompanySystem) -> Result<bool> {
    let Some(assigned_to) = ui::pick_employee(sys, "Assign to")? else {
        return Ok(false);
    };
    let Some(assigned_by) = ui::pick_employee(sys, "Assigned by")? else {
        return Ok(false);
    };
    let name = ui::text("Task title")?;
    let description = ui::text("Task description")?;
    let Some(priority) = ui::pick_priority(Priority::default())? else {
        return Ok(false);
    };
    let due = ui::due_date(None)?;
    let id = sys.create_task(name.clone(), description, assigned_by, assigned_to, priority, due);
    ok(&format!("Task #{id} '{name}' assigned to {}.", sys.employee_name(assigned_to)));
    Ok(true)
}

fn update_task_status(sys: &mut CompanySystem) -> Result<bool> {
    let Some(id) = ui::pick_task(sys, "Task")? else {
        return Ok(false);
    };
    // Preselect the status that normally comes next.
    let next = match sys.tasks[&id].status {
        TaskStatus::Todo => 1,
        TaskStatus::InProgress | TaskStatus::Done => 2,
    };
    let Some(choice) = ui::pick("New status", &TaskStatus::ALL, next)? else {
        return Ok(false);
    };
    let status = TaskStatus::ALL[choice];
    sys.set_task_status(id, status);
    ok(&format!("Task #{id} is now {status}."));
    Ok(true)
}

fn schedule_task(sys: &mut CompanySystem) -> Result<bool> {
    let Some(id) = ui::pick_task(sys, "Task")? else {
        return Ok(false);
    };
    let Some(priority) = ui::pick_priority(sys.tasks[&id].priority)? else {
        return Ok(false);
    };
    let due = ui::due_date(sys.tasks[&id].due_date)?;
    sys.set_task_schedule(id, priority, due);
    ok(&format!("Task #{id}: {priority} priority. {}.", ui::due_text(&sys.tasks[&id], today())));
    Ok(true)
}

fn reassign_task(sys: &mut CompanySystem) -> Result<bool> {
    let Some(id) = ui::pick_task(sys, "Task")? else {
        return Ok(false);
    };
    let Some(to) = ui::pick_colleague(sys, "New assignee", sys.tasks[&id].assigned_to)? else {
        return Ok(false);
    };
    sys.reassign_task(id, to);
    ok(&format!("Task #{id} handed to {}.", sys.employee_name(to)));
    Ok(true)
}

fn delete_task(sys: &mut CompanySystem) -> Result<bool> {
    let Some(id) = ui::pick_task(sys, "Task to delete")? else {
        return Ok(false);
    };
    if !ui::confirm(&format!("Delete '{}'? This cannot be undone", sys.tasks[&id].title))? {
        return Ok(false);
    }
    sys.delete_task(id);
    ok(&format!("Task #{id} deleted."));
    Ok(true)
}

fn show_board(sys: &CompanySystem) {
    title("TASK BOARD");
    let today = today();
    let tasks = sys.tasks_by_urgency(today);
    let columns = TaskStatus::ALL
        .map(|status| tasks.iter().filter(|t| t.status == status).collect::<Vec<_>>());
    let headers = TaskStatus::ALL
        .map(|s| bold(format!("{s} ({})", sys.count_tasks(s))).fg(ui::status_color(s)))
        .to_vec();
    let mut t = ui::table(headers);
    // Lines between rows keep the cards apart.
    t.load_preset(UTF8_FULL).apply_modifier(UTF8_ROUND_CORNERS);
    let rows = columns.iter().map(Vec::len).max().unwrap_or(0);
    for row in 0..rows {
        t.add_row(columns.iter().map(|column| match column.get(row) {
            Some(task) => {
                let card = Cell::new(format!(
                    "#{} {}\n→ {}\n{} priority\n{}",
                    task.id,
                    task.title,
                    sys.employee_name(task.assigned_to),
                    task.priority,
                    ui::due_text(task, today),
                ));
                if task.is_overdue(today) { card.fg(Color::Red) } else { card }
            }
            None => Cell::new(""),
        }));
    }
    println!("{t}");
    if rows == 0 {
        note("No tasks yet.");
    }
}

fn show_tasks(sys: &CompanySystem) {
    title(&format!("TASKS ({})", sys.tasks.len()));
    if sys.tasks.is_empty() {
        return note("No tasks yet.");
    }
    let mut t = ui::table(vec![
        head("ID"),
        head("Status"),
        head("Priority"),
        head("Due"),
        head("Title"),
        head("Description"),
        head("Assigned By"),
        head("Assigned To"),
    ]);
    let today = today();
    for task in sys.tasks_by_urgency(today) {
        t.add_row(vec![
            id_cell(task.id),
            Cell::new(task.status).fg(ui::status_color(task.status)),
            Cell::new(task.priority).fg(ui::priority_color(task.priority)),
            ui::due_cell(task, today),
            bold(&task.title),
            Cell::new(&task.description),
            Cell::new(sys.employee_name(task.assigned_by)),
            Cell::new(sys.employee_name(task.assigned_to)),
        ]);
    }
    println!("{t}");
}

// ───────────────────────── Structure ─────────────────────────

fn add_building(sys: &mut CompanySystem) -> Result<bool> {
    let name = ui::text("Building name")?;
    let address = ui::text("Building address")?;
    let id = sys.create_building(name.clone(), address);
    ok(&format!("Building #{id} '{name}' created."));
    Ok(true)
}

fn add_department(sys: &mut CompanySystem) -> Result<bool> {
    let Some(building_id) = ui::pick_building(sys, "Building for the department")? else {
        return Ok(false);
    };
    let name = ui::text("Department name")?;
    let description = ui::text("Department description")?;
    let id = sys.create_department(building_id, name.clone(), description);
    ok(&format!("Department #{id} '{name}' created."));
    Ok(true)
}

fn add_role(sys: &mut CompanySystem) -> Result<bool> {
    let name = ui::text("Role name")?;
    let description = ui::text("Role description")?;
    let id = sys.create_role(name.clone(), description);
    ok(&format!("Role #{id} '{name}' added."));
    Ok(true)
}

fn add_permission(sys: &mut CompanySystem) -> Result<bool> {
    let name = ui::text("Permission name")?;
    let description = ui::text("Permission description")?;
    let id = sys.create_permission(name.clone(), description);
    ok(&format!("Permission #{id} '{name}' added."));
    Ok(true)
}

fn set_dept_leaders(sys: &mut CompanySystem) -> Result<bool> {
    let Some(dept_id) = ui::pick_department(sys, "Department")? else {
        return Ok(false);
    };
    let dept = &sys.departments[&dept_id];
    let Some(admin) = ui::pick_leader(sys, "Admin", dept.admin_id)? else {
        return Ok(false);
    };
    let Some(manager) = ui::pick_leader(sys, "Manager", dept.manager_id)? else {
        return Ok(false);
    };
    let Some(owner) = ui::pick_leader(sys, "Product owner", dept.product_owner_id)? else {
        return Ok(false);
    };
    sys.assign_department_leaders(dept_id, admin, manager, owner);
    ok("Department leadership updated.");
    Ok(true)
}

fn show_buildings(sys: &CompanySystem) {
    title(&format!("BUILDINGS ({})", sys.buildings.len()));
    if sys.buildings.is_empty() {
        return note("No buildings yet.");
    }
    let mut t = ui::table(vec![
        head("ID"),
        head("Building"),
        head("Address"),
        right(head("Departments")),
        right(head("People")),
    ]);
    for b in sys.buildings.values() {
        t.add_row(vec![
            id_cell(b.id),
            bold(&b.name),
            Cell::new(&b.address),
            right(Cell::new(b.department_ids.len())),
            right(Cell::new(b.employee_ids.len()).fg(Color::Green)),
        ]);
    }
    println!("{t}");
}

fn show_departments(sys: &CompanySystem) {
    title(&format!("DEPARTMENTS ({})", sys.departments.len()));
    if sys.departments.is_empty() {
        return note("No departments yet.");
    }
    let mut t = ui::table(vec![
        head("ID"),
        head("Department"),
        head("Building"),
        head("Admin"),
        head("Manager"),
        head("Product Owner"),
        head("Roles"),
        right(head("People")),
    ]);
    for d in sys.departments.values() {
        t.add_row(vec![
            id_cell(d.id),
            bold(&d.name),
            Cell::new(sys.building_name(d.building_id)),
            Cell::new(sys.opt_employee_name(d.admin_id)),
            Cell::new(sys.opt_employee_name(d.manager_id)),
            Cell::new(sys.opt_employee_name(d.product_owner_id)),
            Cell::new(sys.role_names(d.role_ids.iter().copied())).fg(Color::Yellow),
            right(Cell::new(d.employee_ids.len()).fg(Color::Green)),
        ]);
    }
    println!("{t}");
}

fn show_people_by_building(sys: &CompanySystem) -> Result<()> {
    if let Some(id) = ui::pick_building(sys, "Building")? {
        let b = &sys.buildings[&id];
        title(&format!("PEOPLE IN {} ({})", b.name, b.employee_ids.len()));
        ui::employees_table(sys, b.employee_ids.iter().filter_map(|id| sys.employees.get(id)));
    }
    Ok(())
}

fn show_people_by_department(sys: &CompanySystem) -> Result<()> {
    if let Some(id) = ui::pick_department(sys, "Department")? {
        let d = &sys.departments[&id];
        title(&format!("PEOPLE IN {} ({})", d.name, d.employee_ids.len()));
        ui::employees_table(sys, d.employee_ids.iter().filter_map(|id| sys.employees.get(id)));
    }
    Ok(())
}

// ───────────────────────── Reports ─────────────────────────

fn show_insights(sys: &CompanySystem) {
    title("TASK PROGRESS");
    let total = sys.tasks.len();
    let mut t = ui::table(vec![head("Status"), head("Share"), right(head("Tasks"))]);
    for status in TaskStatus::ALL {
        let count = sys.count_tasks(status);
        let share = format!("{} {}%", ui::bar(count, total, 20), ui::percent(count, total));
        t.add_row(vec![
            Cell::new(status),
            Cell::new(share).fg(ui::status_color(status)),
            right(Cell::new(count)),
        ]);
    }
    println!("{t}");
    match sys.count_overdue(today()) {
        0 => note("Nothing is overdue."),
        n => err(&format!("{n} overdue: see the task board.")),
    }

    title("PAYROLL BY DEPARTMENT");
    let mut t = ui::table(vec![
        head("Department"),
        right(head("People")),
        right(head("Average Salary")),
        right(head("Total Payroll")),
    ]);
    for d in sys.departments.values() {
        let people = d.employee_ids.len();
        let payroll: f64 =
            d.employee_ids.iter().filter_map(|id| sys.employees.get(id)).map(|e| e.salary).sum();
        let average = if people == 0 { 0.0 } else { payroll / people as f64 };
        t.add_row(vec![
            bold(&d.name),
            right(Cell::new(people)),
            right(Cell::new(ui::money(average))),
            right(Cell::new(ui::money(payroll)).fg(Color::Green)),
        ]);
    }
    let payroll: f64 = sys.employees.values().map(|e| e.salary).sum();
    t.add_row(vec![
        bold("Whole company"),
        right(bold(sys.employees.len())),
        Cell::new(""),
        right(bold(ui::money(payroll)).fg(Color::Green)),
    ]);
    println!("{t}");

    title("OPEN TASKS PER PERSON");
    let mut loads: Vec<(usize, String)> =
        sys.employees.values().map(|e| (sys.open_task_count(e), e.full_name())).collect();
    loads.sort_by_key(|(open, _)| std::cmp::Reverse(*open));
    let busiest = loads.first().map_or(0, |(open, _)| *open);
    let mut t = ui::table(vec![head("Person"), head("Load"), right(head("Open"))]);
    for (open, name) in loads {
        t.add_row(vec![
            Cell::new(name),
            Cell::new(ui::bar(open, busiest, 20)).fg(Color::Cyan),
            right(Cell::new(open)),
        ]);
    }
    println!("{t}");
}

// ───────────────────────── Entry Point ─────────────────────────

fn set_up_company() -> Result<CompanySystem> {
    println!("{}\n", style("Set up your company (press Enter to accept a default)").yellow().bold());
    let name = ui::text_or("Company name", "Acme Technologies")?;
    let description = ui::text_or("Company description", "Enterprise Cloud & Software Solutions")?;
    let mut sys = CompanySystem::new(name, description);
    sys.seed_mock_data();
    Ok(sys)
}

fn save(sys: &CompanySystem, path: &Path) {
    if let Err(e) = sys.save(path) {
        err(&format!("Could not save to {}: {e}", path.display()));
    }
}

fn section_menu(
    term: &Term,
    sys: &mut CompanySystem,
    path: &Path,
    name: &str,
    actions: &[Action],
) -> Result<()> {
    let labels: Vec<&str> = actions.iter().map(|a| a.label()).collect();
    let mut last = 0;
    loop {
        term.clear_screen()?;
        ui::print_header(sys);
        let Some(choice) = ui::pick(name, &labels, last)? else {
            return Ok(());
        };
        last = choice;
        if actions[choice].run(sys)? {
            save(sys, path);
        }
        println!("\n  {}", style("Press any key to continue…").dim());
        term.read_key()?;
    }
}

fn usage(problem: &str) -> std::io::Error {
    std::io::Error::other(format!("{problem}\n  Usage: system [serve [port]]"))
}

fn run() -> Result<()> {
    let term = Term::stdout();
    let path = PathBuf::from(
        std::env::var_os("COMPANY_DATA").unwrap_or_else(|| DEFAULT_DATA_FILE.into()),
    );
    let mut args = std::env::args().skip(1);
    match args.next().as_deref() {
        None => {}
        Some("serve") => {
            let port = match args.next() {
                Some(port) => port.parse().map_err(|_| usage(&format!("bad port: {port}")))?,
                None => web::DEFAULT_PORT,
            };
            return Ok(web::serve(path, port)?);
        }
        Some(other) => return Err(usage(&format!("unknown command: {other}")).into()),
    }

    // Stop on an unreadable file instead of starting fresh and overwriting it.
    let saved = CompanySystem::load(&path).map_err(|e| {
        std::io::Error::new(e.kind(), format!("could not read {}: {e}", path.display()))
    })?;

    term.clear_screen()?;
    ui::print_banner();
    let mut sys = match saved {
        Some(sys) => sys,
        None => {
            let sys = set_up_company()?;
            save(&sys, &path);
            sys
        }
    };

    let mut labels: Vec<&str> = SECTIONS.iter().map(|(name, _)| *name).collect();
    labels.push("Exit");
    let mut last = 0;
    loop {
        term.clear_screen()?;
        ui::print_banner();
        ui::print_header(&sys);
        match ui::pick_plain("Main menu", &labels, last)? {
            Some(choice) if choice < SECTIONS.len() => {
                last = choice;
                let (name, actions) = SECTIONS[choice];
                section_menu(&term, &mut sys, &path, name, actions)?;
            }
            Some(_) => break,
            // Esc has nowhere to go back to here, so it must not quit by accident.
            None => {}
        }
    }
    println!("\n  {}\n", style("Goodbye!").cyan().bold());
    Ok(())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("\n  {} {e}", style("✖ Error:").red().bold());
        std::process::exit(1);
    }
}
