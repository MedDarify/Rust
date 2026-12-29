//! Terminal output (tables, cards, messages) and input prompts.

use std::fmt::Display;

use chrono::{Days, NaiveDate};
use comfy_table::modifiers::UTF8_ROUND_CORNERS;
use comfy_table::presets::{UTF8_FULL, UTF8_FULL_CONDENSED};
use comfy_table::{Attribute, Cell, CellAlignment, Color, ContentArrangement, Table};
use console::{style, Term};
use dialoguer::theme::ColorfulTheme;
use dialoguer::{Confirm, Input, MultiSelect, Password, Select};

use crate::model::{today, CompanySystem, Employee, Priority, Task, TaskStatus};

pub type Result<T> = dialoguer::Result<T>;

const BANNER_WIDTH: u16 = 90;

// ───────────────────────── Output ─────────────────────────

pub fn print_banner() {
    // The large banner wraps into noise on narrow terminals.
    if Term::stdout().size().1 < BANNER_WIDTH {
        println!("\n  {}\n", style("COMPANY SYSTEM").cyan().bold());
        return;
    }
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

pub fn print_header(sys: &CompanySystem) {
    let done = sys.count_tasks(TaskStatus::Done);
    let total = sys.tasks.len();
    let overdue = sys.count_overdue(today());
    let overdue_text = if overdue > 0 { format!("{overdue} overdue  ·  ") } else { String::new() };
    let mut table = Table::new();
    table
        .load_preset(UTF8_FULL)
        .apply_modifier(UTF8_ROUND_CORNERS)
        .set_content_arrangement(ContentArrangement::Dynamic);
    table.add_row(vec![
        Cell::new(&sys.company.name).add_attribute(Attribute::Bold).fg(Color::Cyan),
        right(Cell::new(&sys.company.description).fg(Color::DarkGrey)),
    ]);
    table.add_row(vec![
        Cell::new(format!(
            "{} buildings  ·  {} departments  ·  {} people",
            sys.buildings.len(),
            sys.departments.len(),
            sys.employees.len()
        )),
        right(
            Cell::new(format!(
                "{overdue_text}{} open tasks  {} {}%",
                total - done,
                bar(done, total, 10),
                percent(done, total)
            ))
            .fg(if overdue > 0 { Color::Red } else { Color::Green }),
        ),
    ]);
    println!("{table}\n");
}

pub fn ok(msg: &str) {
    println!("\n  {} {}", style("✔").green().bold(), style(msg).green());
}

pub fn err(msg: &str) {
    println!("\n  {} {}", style("✖").red().bold(), style(msg).red());
}

pub fn note(msg: &str) {
    println!("  {}", style(msg).dim());
}

pub fn title(text: &str) {
    println!("\n{}", style(format!("▸ {text}")).magenta().bold());
}

pub fn table(headers: Vec<Cell>) -> Table {
    let mut table = Table::new();
    table
        .load_preset(UTF8_FULL_CONDENSED)
        .apply_modifier(UTF8_ROUND_CORNERS)
        .set_content_arrangement(ContentArrangement::Dynamic)
        .set_header(headers);
    table
}

pub fn head(text: &str) -> Cell {
    Cell::new(text).add_attribute(Attribute::Bold).fg(Color::Cyan)
}

pub fn right(cell: Cell) -> Cell {
    cell.set_alignment(CellAlignment::Right)
}

pub fn bold(text: impl ToString) -> Cell {
    Cell::new(text).add_attribute(Attribute::Bold)
}

pub fn id_cell(id: u32) -> Cell {
    Cell::new(format!("#{id}")).fg(Color::Cyan)
}

pub fn status_color(status: TaskStatus) -> Color {
    match status {
        TaskStatus::Todo => Color::Yellow,
        TaskStatus::InProgress => Color::Cyan,
        TaskStatus::Done => Color::Green,
    }
}

pub fn priority_color(priority: Priority) -> Color {
    match priority {
        Priority::High => Color::Red,
        Priority::Medium => Color::Yellow,
        Priority::Low => Color::DarkGrey,
    }
}

pub fn due_text(task: &Task, today: NaiveDate) -> String {
    let Some(due) = task.due_date else {
        return "No due date".into();
    };
    if task.status == TaskStatus::Done {
        return format!("Due {due}");
    }
    match (due - today).num_days() {
        -1 => format!("OVERDUE 1 day ({due})"),
        days if days < 0 => format!("OVERDUE {} days ({due})", -days),
        0 => format!("Due today ({due})"),
        1 => format!("Due tomorrow ({due})"),
        days => format!("Due in {days} days ({due})"),
    }
}

/// Red when overdue, yellow when due today or tomorrow.
pub fn due_cell(task: &Task, today: NaiveDate) -> Cell {
    let cell = Cell::new(due_text(task, today));
    if task.status == TaskStatus::Done {
        return cell.fg(Color::DarkGrey);
    }
    match task.due_date.map(|due| (due - today).num_days()) {
        Some(days) if days < 0 => cell.fg(Color::Red).add_attribute(Attribute::Bold),
        Some(0 | 1) => cell.fg(Color::Yellow),
        Some(_) => cell,
        None => cell.fg(Color::DarkGrey),
    }
}

/// Rounded to the nearest whole percent.
pub fn percent(part: usize, total: usize) -> usize {
    (part * 100 + total / 2).checked_div(total).unwrap_or(0)
}

pub fn bar(part: usize, total: usize, width: usize) -> String {
    let filled = (part * width).checked_div(total).unwrap_or(0).min(width);
    format!("{}{}", "█".repeat(filled), "░".repeat(width - filled))
}

/// `1234567.5` → `$1,234,567.50`
pub fn money(amount: f64) -> String {
    let text = format!("{amount:.2}");
    let (whole, cents) = text.split_once('.').unwrap_or((&text, "00"));
    let mut grouped = String::new();
    for (i, digit) in whole.chars().enumerate() {
        if i > 0 && (whole.len() - i) % 3 == 0 {
            grouped.push(',');
        }
        grouped.push(digit);
    }
    format!("${grouped}.{cents}")
}

pub fn employees_table<'a>(sys: &CompanySystem, emps: impl IntoIterator<Item = &'a Employee>) {
    let mut t = table(vec![
        head("ID"),
        head("Name"),
        head("Email"),
        head("Department"),
        head("Roles"),
        right(head("Salary")),
        right(head("Tasks")),
    ]);
    for e in emps {
        t.add_row(vec![
            id_cell(e.id),
            bold(format!("{}\n@{}", e.full_name(), e.username)),
            Cell::new(&e.email),
            Cell::new(format!(
                "{}\n{}",
                sys.department_name(e.department_id),
                sys.building_name(e.building_id)
            )),
            Cell::new(sys.role_names(e.role_ids.iter().copied())).fg(Color::Yellow),
            right(Cell::new(money(e.salary)).fg(Color::Green)),
            right(Cell::new(sys.open_task_count(e))),
        ]);
    }
    if t.is_empty() {
        note("No people found.");
    } else {
        println!("{t}");
    }
}

// ───────────────────────── Prompts ─────────────────────────
// Every list prompt returns `None` when the user presses Esc.

pub fn text(label: &str) -> Result<String> {
    text_where(label, |_| Ok(()))
}

/// Non-empty text that must also pass `check`. The result is trimmed.
pub fn text_where(
    label: &str,
    check: impl Fn(&str) -> std::result::Result<(), &'static str>,
) -> Result<String> {
    let value: String = Input::with_theme(&ColorfulTheme::default())
        .with_prompt(label)
        .validate_with(|v: &String| match v.trim() {
            "" => Err("This field cannot be empty"),
            v => check(v),
        })
        .interact_text()?;
    Ok(value.trim().to_string())
}

pub fn text_or(label: &str, default: &str) -> Result<String> {
    let value: String = Input::with_theme(&ColorfulTheme::default())
        .with_prompt(label)
        .default(default.to_string())
        .interact_text()?;
    Ok(value.trim().to_string())
}

pub fn password(label: &str) -> Result<String> {
    Password::with_theme(&ColorfulTheme::default())
        .with_prompt(label)
        .with_confirmation("Repeat password", "The passwords do not match")
        .interact()
}

pub fn age() -> Result<u32> {
    Input::with_theme(&ColorfulTheme::default())
        .with_prompt("Age")
        .default(25)
        .validate_with(|v: &u32| match v {
            16..=100 => Ok(()),
            _ => Err("Age must be between 16 and 100"),
        })
        .interact_text()
}

pub fn salary() -> Result<f64> {
    Input::with_theme(&ColorfulTheme::default())
        .with_prompt("Salary ($)")
        .default(4000.0)
        .validate_with(|v: &f64| match v.is_finite() && *v >= 0.0 {
            true => Ok(()),
            false => Err("Salary must be zero or more"),
        })
        .interact_text()
}

/// Accepts `YYYY-MM-DD`, `+N` for N days from today, or nothing for no date.
fn parse_due(input: &str, today: NaiveDate) -> std::result::Result<Option<NaiveDate>, &'static str> {
    const HELP: &str = "Use YYYY-MM-DD, or +7 for a week from today";
    let input = input.trim();
    if input.is_empty() {
        return Ok(None);
    }
    let date = match input.strip_prefix('+') {
        Some(days) => days.parse().ok().and_then(|n| today.checked_add_days(Days::new(n))),
        None => NaiveDate::parse_from_str(input, "%Y-%m-%d").ok(),
    };
    // Four-digit years only, so typing "26-05-01" is not taken as the year 26.
    match date {
        Some(d) if ("2000-01-01".."9999-12-31").contains(&d.to_string().as_str()) => Ok(Some(d)),
        _ => Err(HELP),
    }
}

pub fn due_date(current: Option<NaiveDate>) -> Result<Option<NaiveDate>> {
    let today = today();
    let value: String = Input::with_theme(&ColorfulTheme::default())
        .with_prompt("Due date (YYYY-MM-DD or +days, empty for none)")
        .with_initial_text(current.map(|d| d.to_string()).unwrap_or_default())
        .allow_empty(true)
        .validate_with(|v: &String| parse_due(v, today).map(|_| ()))
        .interact_text()?;
    Ok(parse_due(&value, today).unwrap_or(None))
}

pub fn pick_priority(current: Priority) -> Result<Option<Priority>> {
    let default = Priority::ALL.iter().position(|p| *p == current).unwrap_or(0);
    Ok(pick("Priority", &Priority::ALL, default)?.map(|i| Priority::ALL[i]))
}

pub fn confirm(question: &str) -> Result<bool> {
    let answer = Confirm::with_theme(&ColorfulTheme::default())
        .with_prompt(question)
        .default(false)
        .interact_opt()?;
    Ok(answer.unwrap_or(false))
}

pub fn pick<S: Display>(prompt: &str, items: &[S], default: usize) -> Result<Option<usize>> {
    pick_plain(&format!("{prompt} {}", style("(Esc to go back)").dim()), items, default)
}

/// Like `pick`, without the hint about going back.
pub fn pick_plain<S: Display>(
    prompt: &str,
    items: &[S],
    default: usize,
) -> Result<Option<usize>> {
    Select::with_theme(&ColorfulTheme::default())
        .with_prompt(prompt)
        .items(items)
        .default(default)
        .interact_opt()
}

pub fn pick_many(prompt: &str, options: Vec<(u32, String)>) -> Result<Option<Vec<u32>>> {
    let (ids, labels): (Vec<u32>, Vec<String>) = options.into_iter().unzip();
    let picked = MultiSelect::with_theme(&ColorfulTheme::default())
        .with_prompt(format!("{prompt} {}", style("(Space to toggle, Enter to confirm)").dim()))
        .items(&labels)
        .interact_opt()?;
    Ok(picked.map(|rows| rows.into_iter().map(|i| ids[i]).collect()))
}

fn pick_id(prompt: &str, options: Vec<(u32, String)>, empty: &str) -> Result<Option<u32>> {
    if options.is_empty() {
        err(empty);
        return Ok(None);
    }
    let (ids, labels): (Vec<u32>, Vec<String>) = options.into_iter().unzip();
    Ok(pick(prompt, &labels, 0)?.map(|i| ids[i]))
}

pub fn pick_building(sys: &CompanySystem, prompt: &str) -> Result<Option<u32>> {
    let options = sys
        .buildings
        .values()
        .map(|b| (b.id, format!("#{} {} ({}, {} people)", b.id, b.name, b.address, b.employee_ids.len())))
        .collect();
    pick_id(prompt, options, "No buildings yet. Create one first.")
}

pub fn pick_department(sys: &CompanySystem, prompt: &str) -> Result<Option<u32>> {
    let options = sys
        .departments
        .values()
        .map(|d| {
            let building = sys.building_name(d.building_id);
            (d.id, format!("#{} {} [{}] ({} people)", d.id, d.name, building, d.employee_ids.len()))
        })
        .collect();
    pick_id(prompt, options, "No departments yet. Create one first.")
}

fn employee_options(sys: &CompanySystem, except: Option<u32>) -> Vec<(u32, String)> {
    sys.employees
        .values()
        .filter(|e| Some(e.id) != except)
        .map(|e| (e.id, format!("#{} {} (@{})", e.id, e.full_name(), e.username)))
        .collect()
}

pub fn pick_employee(sys: &CompanySystem, prompt: &str) -> Result<Option<u32>> {
    pick_id(prompt, employee_options(sys, None), "No employees yet. Hire someone first.")
}

pub fn pick_colleague(sys: &CompanySystem, prompt: &str, except: u32) -> Result<Option<u32>> {
    pick_id(prompt, employee_options(sys, Some(except)), "There is nobody else to choose.")
}

/// Outer `None` means cancelled; `Some(None)` means the seat is left empty.
pub fn pick_leader(
    sys: &CompanySystem,
    prompt: &str,
    current: Option<u32>,
) -> Result<Option<Option<u32>>> {
    let options = employee_options(sys, None);
    let mut labels = vec!["Nobody".to_string()];
    labels.extend(options.iter().map(|(_, label)| label.clone()));
    let default = options.iter().position(|(id, _)| Some(*id) == current).map_or(0, |i| i + 1);
    Ok(pick(prompt, &labels, default)?.map(|i| i.checked_sub(1).map(|i| options[i].0)))
}

pub fn pick_task(sys: &CompanySystem, prompt: &str) -> Result<Option<u32>> {
    let today = today();
    let options = sys
        .tasks_by_urgency(today)
        .into_iter()
        .map(|t| {
            let due = due_text(t, today);
            (t.id, format!("#{} [{}] {}  ·  {}  ·  {due}", t.id, t.status, t.title, t.priority))
        })
        .collect();
    pick_id(prompt, options, "No tasks yet.")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn money_groups_thousands() {
        assert_eq!(money(0.0), "$0.00");
        assert_eq!(money(999.0), "$999.00");
        assert_eq!(money(1_234_567.5), "$1,234,567.50");
    }

    #[test]
    fn due_dates_parse() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 30).unwrap();
        let date = NaiveDate::from_ymd_opt;
        assert_eq!(parse_due("  ", today), Ok(None));
        assert_eq!(parse_due("2027-02-28", today), Ok(date(2027, 2, 28)));
        assert_eq!(parse_due("+3", today), Ok(date(2027, 1, 2)));
        for bad in ["2027-02-30", "26-05-01", "soon", "+", "+-1", "+99999999999"] {
            assert!(parse_due(bad, today).is_err(), "{bad} should be rejected");
        }
    }

    #[test]
    fn bars_and_percentages_handle_zero_totals() {
        assert_eq!(bar(0, 0, 4), "░░░░");
        assert_eq!(bar(1, 2, 4), "██░░");
        assert_eq!(percent(0, 0), 0);
        assert_eq!(percent(1, 3), 33);
        assert_eq!(percent(2, 3), 67);
    }
}
