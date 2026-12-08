use std::collections::HashMap;
use std::env;
use std::fmt;
use std::fs;
use std::io::ErrorKind;
use std::process;

const RESET: &str = "\x1b[0m";
const BOLD: &str = "\x1b[1m";
const CYAN: &str = "\x1b[36m";
const GREEN: &str = "\x1b[32m";
const YELLOW: &str = "\x1b[33m";
const RED: &str = "\x1b[31m";
const DIM: &str = "\x1b[2m";

struct Config {
    path: String,
    top: u32,
    min: u32,
}

struct FileAnalyzer {
    word_counts: HashMap<String, usize>,
    config: Config,
}

impl FileAnalyzer {
    fn new(config: Config) -> Self {
        Self {
            word_counts: HashMap::new(),
            config,
        }
    }

    fn analyze(&mut self) -> Result<(), WordCountError> {
        let content = fs::read_to_string(&self.config.path).map_err(|err| match err.kind() {
            ErrorKind::NotFound => WordCountError::FileNotFound(self.config.path.clone()),
            _ => WordCountError::ReadFailed(err.to_string()),
        })?;

        if content.trim().is_empty() {
            return Err(WordCountError::EmptyFile);
        }

        let min_len = self.config.min as usize;

        for raw_word in content.split_whitespace() {
            let word: String = raw_word
                .chars()
                .filter(|c| c.is_alphanumeric())
                .flat_map(|c| c.to_lowercase())
                .collect();

            if word.chars().count() >= min_len {
                *self.word_counts.entry(word).or_insert(0) += 1;
            }
        }

        Ok(())
    }

    fn print_top_words(&self) {
        let mut entries: Vec<(&String, &usize)> = self.word_counts.iter().collect();
        entries.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));

        println!(
            "\n{CYAN}{BOLD}Top {} words (min length {}):{RESET}",
            self.config.top, self.config.min
        );

        for (i, (word, count)) in entries.into_iter().take(self.config.top as usize).enumerate() {
            println!(
                "  {DIM}{:>2}.{RESET} {YELLOW}{:<18}{RESET} {GREEN}{BOLD}{}{RESET}",
                i + 1,
                word,
                count
            );
        }
    }
}

enum WordCountError {
    EmptyFile,
    MissingArgument(String),
    FileNotFound(String),
    ReadFailed(String),
    InvalidCounter(String),
}

impl fmt::Display for WordCountError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            WordCountError::EmptyFile => write!(f, "The file content cannot be empty."),
            WordCountError::MissingArgument(name) => write!(f, "Missing argument: {name}."),
            WordCountError::InvalidCounter(value) => {
                write!(f, "'{value}' is not a valid positive integer.")
            }
            WordCountError::ReadFailed(reason) => write!(f, "Cannot read file content: {reason}."),
            WordCountError::FileNotFound(name) => write!(f, "File '{name}' not found."),
        }
    }
}

impl Config {
    fn from_args() -> Result<Self, WordCountError> {
        let mut args = env::args().skip(1);

        let path = args
            .next()
            .ok_or_else(|| WordCountError::MissingArgument("file path".to_string()))?;

        let mut top: u32 = 100;
        let mut min: u32 = 1;

        while let Some(arg) = args.next() {
            match arg.as_str() {
                "--top" | "-t" => {
                    let val = args
                        .next()
                        .ok_or_else(|| WordCountError::MissingArgument("--top".to_string()))?;
                    top = val
                        .parse()
                        .map_err(|_| WordCountError::InvalidCounter(val))?;
                }
                "--min" | "-m" => {
                    let val = args
                        .next()
                        .ok_or_else(|| WordCountError::MissingArgument("--min".to_string()))?;
                    min = val
                        .parse()
                        .map_err(|_| WordCountError::InvalidCounter(val))?;
                }
                _ => return Err(WordCountError::MissingArgument(format!("unknown flag '{arg}'"))),
            }
        }

        Ok(Config { path, top, min })
    }
}

fn print_banner() {
    println!("{CYAN}{BOLD}╔════════════════════════════════════════════╗{RESET}");
    println!("{CYAN}{BOLD}║{RESET}  {YELLOW}{BOLD}◈{RESET}          {GREEN}{BOLD}FILE WORD COUNTER{RESET}           {YELLOW}{BOLD}◈{RESET}  {CYAN}{BOLD}║{RESET}");
    println!("{CYAN}{BOLD}╟────────────────────────────────────────────╢{RESET}");
    println!("{CYAN}{BOLD}║{RESET}     {GREEN}Lines{RESET}  {DIM}•{RESET}  {YELLOW}Words{RESET}  {DIM}•{RESET}  {CYAN}Chars{RESET}  {DIM}•{RESET}  {BOLD}Bytes{RESET}    {CYAN}{BOLD}║{RESET}");
    println!("{CYAN}{BOLD}╚════════════════════════════════════════════╝{RESET}\n");
}

fn main() {
    print_banner();

    let config = match Config::from_args() {
        Ok(cfg) => cfg,
        Err(err) => {
            eprintln!("{RED}{BOLD}Error:{RESET} {err}");
            eprintln!("{DIM}Usage: cargo run -- <file_path> [--top <n>] [--min <n>]{RESET}");
            process::exit(1);
        }
    };

    println!(
        "{GREEN}Analyzing:{RESET} {} {DIM}(top: {}, min length: {}){RESET}",
        config.path, config.top, config.min
    );

    let mut analyzer = FileAnalyzer::new(config);

    if let Err(err) = analyzer.analyze() {
        eprintln!("{RED}{BOLD}Error:{RESET} {err}");
        process::exit(1);
    }

    analyzer.print_top_words();
}