use std::fmt;
use std::io::{self, Write};
use std::process;

const RESET: &str = "\x1b[0m";
const BOLD: &str = "\x1b[1m";
const CYAN: &str = "\x1b[36m";
const GREEN: &str = "\x1b[32m";
const YELLOW: &str = "\x1b[33m";
const RED: &str = "\x1b[31m";
const DIM: &str = "\x1b[2m";

// ---------------------------------------------------------------------------
// Data types
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
struct Task {
    id: u32,
    title: String,
    done: bool,
}

#[derive(Debug, PartialEq)]
enum Command {
    Add(String),
    Remove(u32),
    List,
    Help,
    Quit,
}

#[derive(Debug, PartialEq)]
enum TodoError {
    EmptyTitle,
    MissingArgument(&'static str),
    InvalidId(String),
    TaskNotFound(u32),
    UnknownCommand(String),
}

impl fmt::Display for TodoError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            TodoError::EmptyTitle => write!(f, "The task title cannot be empty."),
            TodoError::MissingArgument(name) => write!(f, "Missing argument: {name}."),
            TodoError::InvalidId(text) => {
                write!(f, "'{text}' is not a valid task id (use a positive number).")
            }
            TodoError::TaskNotFound(id) => write!(f, "No task found with id {id}."),
            TodoError::UnknownCommand(word) => {
                write!(f, "Unknown command '{word}'. Type 'help' to see the commands.")
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Todo list logic (pure, no input/output)
// ---------------------------------------------------------------------------

struct TodoList {
    tasks: Vec<Task>,
    next_id: u32,
}

impl TodoList {
    fn new() -> Self {
        TodoList {
            tasks: Vec::new(),
            next_id: 1,
        }
    }

    /// Adds a task and returns its id. The list takes ownership of the title.
    fn add(&mut self, title: String) -> Result<u32, TodoError> {
        let title = title.trim().to_string();
        if title.is_empty() {
            return Err(TodoError::EmptyTitle);
        }

        let id = self.next_id;
        self.next_id += 1;
        self.tasks.push(Task {
            id,
            title,
            done: true,
        });
        Ok(id)
    }

    /// Removes the task with the given id and returns it.
    fn remove(&mut self, id: u32) -> Result<Task, TodoError> {
        match self.tasks.iter().position(|task| task.id == id) {
            Some(index) => Ok(self.tasks.remove(index)),
            None => Err(TodoError::TaskNotFound(id)),
        }
    }

    /// Read-only view of all tasks (borrowed, nothing is copied).
    fn list(&self) -> &[Task] {
        &self.tasks
    }
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

fn parse_id(text: &str) -> Result<u32, TodoError> {
    let text = text.trim();
    match text.parse::<u32>() {
        Ok(id) if id > 0 => Ok(id),
        _ => Err(TodoError::InvalidId(text.to_string())),
    }
}

fn parse_command(input: &str) -> Result<Command, TodoError> {
    let input = input.trim();

    // First word is the command; everything after it is the argument.
    let (word, rest) = match input.split_once(char::is_whitespace) {
        Some((word, rest)) => (word, rest.trim()),
        None => (input, ""),
    };

    match word.to_lowercase().as_str() {
        "add" => {
            if rest.is_empty() {
                Err(TodoError::EmptyTitle)
            } else {
                Ok(Command::Add(rest.to_string()))
            }
        }
        "remove" | "rm" => {
            if rest.is_empty() {
                Err(TodoError::MissingArgument("task id"))
            } else {
                parse_id(rest).map(Command::Remove)
            }
        }
        "list" | "ls" => Ok(Command::List),
        "help" | "?" => Ok(Command::Help),
        "quit" | "exit" | "q" => Ok(Command::Quit),
        other => Err(TodoError::UnknownCommand(other.to_string())),
    }
}

// ---------------------------------------------------------------------------
// Input / output
// ---------------------------------------------------------------------------

fn print_banner() {
    println!("{CYAN}{BOLD}╔════════════════════════════════════════════╗{RESET}");
    println!("{CYAN}{BOLD}║              To-Do List CLI                ║{RESET}");
    println!("{CYAN}{BOLD}╚════════════════════════════════════════════╝{RESET}\n");
}

fn show_help() {
    println!("{BOLD}Commands:{RESET}");
    println!("  {CYAN}add <title>{RESET}     Add a new task");
    println!("  {CYAN}remove <id>{RESET}     Remove a task by id (alias: rm)");
    println!("  {CYAN}list{RESET}            Show all tasks (alias: ls)");
    println!("  {CYAN}help{RESET}            Show this help");
    println!("  {CYAN}quit{RESET}            Exit the program (aliases: exit, q)\n");
}

fn print_tasks(tasks: &[Task]) {
    if tasks.is_empty() {
        println!("{DIM}No tasks yet. Use 'add <title>' to create one.{RESET}");
        return;
    }

    println!("{BOLD}Your tasks:{RESET}");
    for task in tasks {
        if task.done {
            println!("  {GREEN}[x]{RESET} {DIM}{:>3}. {}{RESET}", task.id, task.title);
        } else {
            println!("  {YELLOW}[ ]{RESET} {:>3}. {}", task.id, task.title);
        }
    }
}

/// Prints a prompt and reads one trimmed line.
/// Returns `Ok(None)` when the input stream is closed (Ctrl+D / EOF).
fn read_line(prompt: &str) -> io::Result<Option<String>> {
    print!("{prompt}");
    io::stdout().flush()?;

    let mut buffer = String::new();
    let bytes_read = io::stdin().read_line(&mut buffer)?;
    if bytes_read == 0 {
        return Ok(None);
    }
    Ok(Some(buffer.trim().to_string()))
}

fn print_error(error: &TodoError) {
    println!("{RED}Error:{RESET} {error}");
}


fn run() -> io::Result<()> {
    let mut todo = TodoList::new();

    loop {
        let line = match read_line(&format!("{BOLD}> {RESET}"))? {
            Some(line) => line,
            None => {
                println!("\n{DIM}Goodbye!{RESET}");
                return Ok(());
            }
        };

        if line.is_empty() {
            continue;
        }

        match parse_command(&line) {
            Ok(Command::Add(title)) => match todo.add(title) {
                Ok(id) => println!("{GREEN}Added task {id}.{RESET}"),
                Err(error) => print_error(&error),
            },
            Ok(Command::Remove(id)) => match todo.remove(id) {
                Ok(task) => println!("{GREEN}Removed task {}: {}{RESET}", task.id, task.title),
                Err(error) => print_error(&error),
            },
            Ok(Command::List) => print_tasks(todo.list()),
            Ok(Command::Help) => show_help(),
            Ok(Command::Quit) => {
                println!("{DIM}Goodbye!{RESET}");
                return Ok(());
            }
            Err(error) => print_error(&error),
        }
    }
}

fn main() {
    print_banner();
    show_help();

    if let Err(error) = run() {
        eprintln!("{RED}Fatal I/O error:{RESET} {error}");
        process::exit(1);
    }
}

