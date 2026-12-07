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

#[derive(Clone, Copy)]
enum Difficulty {
    Easy,
    Medium,
    Hard,
}

impl Difficulty {
    fn max(self) -> u32 {
        match self {
            Difficulty::Easy => 50,
            Difficulty::Medium => 100,
            Difficulty::Hard => 1000,
        }
    }

    fn max_attempts(self) -> usize {
        match self {
            Difficulty::Easy => 6,
            Difficulty::Medium => 7,
            Difficulty::Hard => 10,
        }
    }

    fn label(self) -> &'static str {
        match self {
            Difficulty::Easy => "Easy (1–50)",
            Difficulty::Medium => "Medium (1–100)",
            Difficulty::Hard => "Hard (1–1000)",
        }
    }
}

fn main() {
    println!("{CYAN}{BOLD}╔════════════════════════════════════╗{RESET}");
    println!("{CYAN}{BOLD}║       NUMBER GUESSING GAME         ║{RESET}");
    println!("{CYAN}{BOLD}╚════════════════════════════════════╝{RESET}\n");

    loop {
        let difficulty = select_difficulty();
        play_game(difficulty);

        if !ask_play_again() {
            println!("\n{CYAN}Thanks for playing!{RESET}");
            break;
        }
        println!();
    }
}

fn generate_secret(max_val: u32) -> u32 {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("Time went backwards")
        .subsec_nanos();
    (nanos % max_val) + 1
}

fn select_difficulty() -> Difficulty {
    println!("{BOLD}Select difficulty:{RESET}");
    println!("  {CYAN}1{RESET} - Easy   (1 to 50, 6 tries)");
    println!("  {CYAN}2{RESET} - Medium (1 to 100, 7 tries)");
    println!("  {CYAN}3{RESET} - Hard   (1 to 1000, 10 tries)");

    loop {
        let input = prompt("\nChoice [1-3]: ");
        match input.trim() {
            "1" => return Difficulty::Easy,
            "2" => return Difficulty::Medium,
            "3" => return Difficulty::Hard,
            _ => println!("{RED}✖ Please choose 1, 2, or 3.{RESET}"),
        }
    }
}

fn play_game(difficulty: Difficulty) {
    let max_val = difficulty.max();
    let max_attempts = difficulty.max_attempts();
    let secret_number = generate_secret(max_val);
    let mut guesses: Vec<u32> = Vec::with_capacity(max_attempts);

    println!(
        "\n{DIM}Mode: {} | Guess between 1 and {max_val} ({max_attempts} tries max).{RESET}\n",
        difficulty.label()
    );

    while guesses.len() < max_attempts {
        let attempt = guesses.len() + 1;
        let label = format!("{BOLD}Attempt {attempt}/{max_attempts}{RESET} > ");

        let Some(guess) = read_guess(&label, max_val) else {
            continue;
        };

        guesses.push(guess);

        match guess.cmp(&secret_number) {
            Ordering::Less => println!("{YELLOW}▲ Too small!{RESET}\n"),
            Ordering::Greater => println!("{YELLOW}▼ Too big!{RESET}\n"),
            Ordering::Equal => {
                let tries = guesses.len();
                let noun = if tries == 1 { "try" } else { "tries" };
                println!("\n{GREEN}{BOLD}✔ You won in {tries} {noun}!{RESET}");
                print_summary(&guesses);
                return;
            }
        }
    }

    println!("\n{RED}{BOLD}✖ Out of tries! The secret number was {secret_number}.{RESET}");
    print_summary(&guesses);
}

fn read_guess(prompt_text: &str, max_val: u32) -> Option<u32> {
    let input = prompt(prompt_text);
    let Ok(num) = input.trim().parse::<u32>() else {
        println!("{RED}✖ Invalid input. Enter a whole number.{RESET}\n");
        return None;
    };

    if !(1..=max_val).contains(&num) {
        println!("{RED}✖ Out of range! Enter a number between 1 and {max_val}.{RESET}\n");
        return None;
    }

    Some(num)
}

fn ask_play_again() -> bool {
    loop {
        let answer = prompt("\nPlay again? [y/n]: ");
        match answer.trim().to_ascii_lowercase().as_str() {
            "y" | "yes" => return true,
            "n" | "no" => return false,
            _ => println!("{RED}✖ Please answer 'y' or 'n'.{RESET}"),
        }
    }
}

fn prompt(text: &str) -> String {
    print!("{text}");
    io::stdout().flush().expect("Failed to flush stdout");

    let mut input = String::new();
    io::stdin()
        .read_line(&mut input)
        .expect("Failed to read line");
    input
}

fn print_summary(guesses: &[u32]) {
    let formatted: Vec<String> = guesses.iter().map(u32::to_string).collect();

    println!("{CYAN}──────────────────────────────────────{RESET}");
    println!("{BOLD}Attempts used :{RESET} {}", guesses.len());
    println!("{BOLD}Guess history :{RESET} [{}]", formatted.join(" → "));
    println!("{CYAN}──────────────────────────────────────{RESET}");
}