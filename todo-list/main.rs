use std::cmp::Ordering;
use std::io::{self, Write};
use std::time::{SystemTime, UNIX_EPOCH};

const RESET: &str = "\x1b[0m";
const BOLD: &str = "\x1b[1m";
const CYAN: &str = "\x1b[36m";
const GREEN: &str = "\x1b[32m";
const YELLOW: &str = "\x1b[33m";
const RED: &str = "\x1b[31m";
const DIM: &str = "\x1b[2m";

fn main() {
    let secret_number = generate_secret();
    let mut guesses: Vec<u32> = Vec::new();

    println!("{CYAN}{BOLD}╔════════════════════════════════════╗{RESET}");
    println!("{CYAN}{BOLD}║       NUMBER GUESSING GAME         ║{RESET}");
    println!("{CYAN}{BOLD}╚════════════════════════════════════╝{RESET}");
    println!("{DIM}Guess the secret number between 1 and 100.{RESET}\n");

    loop {
        print!("{BOLD}Attempt #{}{RESET} > ", guesses.len() + 1);
        io::stdout().flush().expect("Failed to flush stdout");

        let mut input = String::new();
        io::stdin()
            .read_line(&mut input)
            .expect("Failed to read line");

        let guess: u32 = match input.trim().parse() {
            Ok(num) => num,
            Err(_) => {
                println!("{RED}✖ Invalid input. Please enter a valid positive number.{RESET}\n");
                continue;
            }
        };

        guesses.push(guess);

        match guess.cmp(&secret_number) {
            Ordering::Less => println!("{YELLOW}▲ Too small!{RESET}\n"),
            Ordering::Greater => println!("{YELLOW}▼ Too big!{RESET}\n"),
            Ordering::Equal => {
                println!("\n{GREEN}{BOLD}✔ You win! The secret number was {secret_number}.{RESET}");
                print_summary(&guesses);
                break;
            }
        }
    }
}

fn generate_secret() -> u32 {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("Time went backwards")
        .subsec_nanos();
    (nanos % 100) + 1
}

fn print_summary(guesses: &[u32]) {
    let formatted: Vec<String> = guesses.iter().map(|g| g.to_string()).collect();

    println!("{CYAN}──────────────────────────────────────{RESET}");
    println!("{BOLD}Total attempts :{RESET} {}", guesses.len());
    println!("{BOLD}Guess history  :{RESET} [{}]", formatted.join(" → "));
    println!("{CYAN}──────────────────────────────────────{RESET}");
}