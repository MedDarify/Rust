use std::io::{self, Write};
use std::time::{SystemTime, UNIX_EPOCH};

const RESET: &str = "\x1b[0m";
const BOLD: &str = "\x1b[1m";
const CYAN: &str = "\x1b[36m";
const GREEN: &str = "\x1b[32m";
const YELLOW: &str = "\x1b[33m";
const RED: &str = "\x1b[31m";
const DIM: &str = "\x1b[2m";

#[derive(Clone, Copy, PartialEq)]
enum Move {
    Rock,
    Paper,
    Scissors,
}

impl Move {
    fn from_input(input: &str) -> Option<Self> {
        match input.trim().to_lowercase().as_str() {
            "r" | "rock" | "1" => Some(Move::Rock),
            "p" | "paper" | "2" => Some(Move::Paper),
            "s" | "scissors" | "3" => Some(Move::Scissors),
            _ => None,
        }
    }

    fn label(self) -> &'static str {
        match self {
            Move::Rock => "Rock",
            Move::Paper => "Paper",
            Move::Scissors => "Scissors",
        }
    }

    fn random(seed: u64) -> Self {
        match seed % 3 {
            0 => Move::Rock,
            1 => Move::Paper,
            _ => Move::Scissors,
        }
    }

    fn beats(self, other: Move) -> bool {
        matches!(
            (self, other),
            (Move::Rock, Move::Scissors)
                | (Move::Paper, Move::Rock)
                | (Move::Scissors, Move::Paper)
        )
    }
}

fn print_banner() {
    println!("{CYAN}{BOLD}╔════════════════════════════════════════════╗{RESET}");
    println!("{CYAN}{BOLD}║{RESET}  {YELLOW}{BOLD}◈{RESET}        {GREEN}{BOLD}ROCK  PAPER  SCISSORS{RESET}         {YELLOW}{BOLD}◈{RESET}  {CYAN}{BOLD}║{RESET}");
    println!("{CYAN}{BOLD}╟────────────────────────────────────────────╢{RESET}");
    println!("{CYAN}{BOLD}║{RESET}     {GREEN}Rock{RESET}   {DIM}•{RESET}    {YELLOW}Paper{RESET}    {DIM}•{RESET}   {CYAN}Scissors{RESET}     {CYAN}{BOLD}║{RESET}");
    println!("{CYAN}{BOLD}╚════════════════════════════════════════════╝{RESET}\n");
}

fn pseudo_seed(round: u64) -> u64 {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.subsec_nanos() as u64)
        .unwrap_or(0);
    nanos.wrapping_mul(6364136223846793005).wrapping_add(round)
}

fn main() {
    print_banner();
    println!("{DIM}Enter [r]ock, [p]aper, [s]cissors, or [q]uit.{RESET}\n");

    let mut wins = 0u32;
    let mut losses = 0u32;
    let mut draws = 0u32;
    let mut round = 0u64;

    loop {
        print!("{CYAN}{BOLD}Your move > {RESET}");
        io::stdout().flush().unwrap();

        let mut input = String::new();
        if io::stdin().read_line(&mut input).is_err() {
            break;
        }

        if matches!(input.trim().to_lowercase().as_str(), "q" | "quit" | "exit") {
            break;
        }

        let Some(player) = Move::from_input(&input) else {
            println!("{RED}Invalid choice.{RESET} {DIM}Use r, p, s, or q.{RESET}\n");
            continue;
        };

        round += 1;
        let cpu = Move::random(pseudo_seed(round));

        println!(
            "  You: {YELLOW}{BOLD}{}{RESET}  {DIM}vs{RESET}  CPU: {CYAN}{BOLD}{}{RESET}",
            player.label(),
            cpu.label()
        );

        if player == cpu {
            draws += 1;
            println!("  {YELLOW}{BOLD}Draw!{RESET}");
        } else if player.beats(cpu) {
            wins += 1;
            println!("  {GREEN}{BOLD}You win!{RESET}");
        } else {
            losses += 1;
            println!("  {RED}{BOLD}You lose!{RESET}");
        }

        println!(
            "  {DIM}Score — Wins: {GREEN}{wins}{RESET}{DIM} | Losses: {RED}{losses}{RESET}{DIM} | Draws: {YELLOW}{draws}{RESET}\n"
        );
    }

    println!(
        "\n{CYAN}{BOLD}Final Score:{RESET} {GREEN}{wins}W{RESET} - {RED}{losses}L{RESET} - {YELLOW}{draws}D{RESET}"
    );
}