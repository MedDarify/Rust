use std::io::{self, Write};

const RESET: &str = "\x1b[0m";
const BOLD: &str = "\x1b[1m";
const CYAN: &str = "\x1b[36m";
const GREEN: &str = "\x1b[32m";
const YELLOW: &str = "\x1b[33m";
const RED: &str = "\x1b[31m";
const DIM: &str = "\x1b[2m";

#[derive(Clone, Copy)]
enum Convert {
    Temperature,
    Weight,
    Length,
}

#[derive(Clone, Copy)]
enum Operation {
    CelsiusToFahrenheit,
    FahrenheitToCelsius,
    CelsiusToKelvin,
    KelvinToCelsius,
    KgToLbs,
    LbsToKg,
    GramsToOunces,
    OuncesToGrams,
    KmToMiles,
    MilesToKm,
    MetersToFeet,
    FeetToMeters,
}

struct ConversionRecord {
    category: &'static str,
    input: f64,
    from_unit: &'static str,
    output: f64,
    to_unit: &'static str,
}

enum MenuChoice {
    Category(Convert),
    History,
    Quit,
}

impl Convert {
    fn from_choice(choice: &str) -> Option<Self> {
        match choice {
            "1" => Some(Self::Temperature),
            "2" => Some(Self::Weight),
            "3" => Some(Self::Length),
            _ => None,
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Temperature => "Temperature",
            Self::Weight => "Weight",
            Self::Length => "Length",
        }
    }

    fn operations(self) -> &'static [Operation] {
        match self {
            Self::Temperature => &[
                Operation::CelsiusToFahrenheit,
                Operation::FahrenheitToCelsius,
                Operation::CelsiusToKelvin,
                Operation::KelvinToCelsius,
            ],
            Self::Weight => &[
                Operation::KgToLbs,
                Operation::LbsToKg,
                Operation::GramsToOunces,
                Operation::OuncesToGrams,
            ],
            Self::Length => &[
                Operation::KmToMiles,
                Operation::MilesToKm,
                Operation::MetersToFeet,
                Operation::FeetToMeters,
            ],
        }
    }
}

impl Operation {
    fn label(self) -> &'static str {
        match self {
            Self::CelsiusToFahrenheit => "Celsius (°C)    → Fahrenheit (°F)",
            Self::FahrenheitToCelsius => "Fahrenheit (°F) → Celsius (°C)",
            Self::CelsiusToKelvin => "Celsius (°C)    → Kelvin (K)",
            Self::KelvinToCelsius => "Kelvin (K)      → Celsius (°C)",
            Self::KgToLbs => "Kilograms (kg)  → Pounds (lbs)",
            Self::LbsToKg => "Pounds (lbs)    → Kilograms (kg)",
            Self::GramsToOunces => "Grams (g)       → Ounces (oz)",
            Self::OuncesToGrams => "Ounces (oz)     → Grams (g)",
            Self::KmToMiles => "Kilometers (km) → Miles (mi)",
            Self::MilesToKm => "Miles (mi)      → Kilometers (km)",
            Self::MetersToFeet => "Meters (m)      → Feet (ft)",
            Self::FeetToMeters => "Feet (ft)       → Meters (m)",
        }
    }

    fn execute(self, v: f64) -> (f64, &'static str, &'static str) {
        match self {
            Self::CelsiusToFahrenheit => ((v * 9.0 / 5.0) + 32.0, "°C", "°F"),
            Self::FahrenheitToCelsius => ((v - 32.0) * 5.0 / 9.0, "°F", "°C"),
            Self::CelsiusToKelvin => (v + 273.15, "°C", "K"),
            Self::KelvinToCelsius => (v - 273.15, "K", "°C"),
            Self::KgToLbs => (v * 2.204_623, "kg", "lbs"),
            Self::LbsToKg => (v / 2.204_623, "lbs", "kg"),
            Self::GramsToOunces => (v * 0.035_274, "g", "oz"),
            Self::OuncesToGrams => (v / 0.035_274, "oz", "g"),
            Self::KmToMiles => (v * 0.621_371, "km", "mi"),
            Self::MilesToKm => (v / 0.621_371, "mi", "km"),
            Self::MetersToFeet => (v * 3.280_84, "m", "ft"),
            Self::FeetToMeters => (v / 3.280_84, "ft", "m"),
        }
    }
}

fn main() {
    println!("{CYAN}{BOLD}╔════════════════════════════════════════════╗{RESET}");
    println!("{CYAN}{BOLD}║      Temperature / Unit Converter CLI      ║{RESET}");
    println!("{CYAN}{BOLD}╚════════════════════════════════════════════╝{RESET}\n");

    let mut history: Vec<ConversionRecord> = Vec::new();

    loop {
        let category = match select_menu(history.len()) {
            MenuChoice::Category(cat) => cat,
            MenuChoice::History => {
                print_history(&history);
                continue;
            }
            MenuChoice::Quit => {
                if !history.is_empty() {
                    print_history(&history);
                }
                println!("{CYAN}Goodbye!{RESET}");
                break;
            }
        };

        let Some(operation) = select_operation(category) else {
            println!();
            continue;
        };

        let Some(value) = read_value("Enter value to convert: ") else {
            continue;
        };

        let (result, from_unit, to_unit) = operation.execute(value);

        history.push(ConversionRecord {
            category: category.label(),
            input: value,
            from_unit,
            output: result,
            to_unit,
        });

        println!("\n{CYAN}────────────────────────────────────────────{RESET}");
        println!("{GREEN}{BOLD}✔ {value:.2} {from_unit} = {result:.2} {to_unit}{RESET}");
        println!("{CYAN}────────────────────────────────────────────{RESET}\n");
    }
}

fn select_menu(history_count: usize) -> MenuChoice {
    println!("{BOLD}Step 1 — Choose conversion type:{RESET}");
    println!("  {CYAN}1{RESET} - Temperature");
    println!("  {CYAN}2{RESET} - Weight");
    println!("  {CYAN}3{RESET} - Length");
    println!("  {CYAN}h{RESET} - History ({history_count})");
    println!("  {DIM}q - Quit{RESET}");

    loop {
        let input = prompt("\nChoice [1-3, h, q]: ");
        let trimmed = input.trim();
        if trimmed.eq_ignore_ascii_case("q") {
            return MenuChoice::Quit;
        }
        if trimmed.eq_ignore_ascii_case("h") {
            return MenuChoice::History;
        }
        if let Some(category) = Convert::from_choice(trimmed) {
            return MenuChoice::Category(category);
        }
        println!("{RED}✖ Invalid choice. Enter 1–3, 'h', or 'q'.{RESET}");
    }
}

fn select_operation(category: Convert) -> Option<Operation> {
    let ops = category.operations();
    println!("\n{BOLD}Step 2 — {} operations:{RESET}", category.label());
    for (idx, op) in ops.iter().enumerate() {
        println!("  {CYAN}{}{RESET} - {}", idx + 1, op.label());
    }
    println!("  {DIM}b - Back to categories{RESET}");

    loop {
        let input = prompt(&format!("\nOperation [1-{}, b]: ", ops.len()));
        let trimmed = input.trim();
        if trimmed.eq_ignore_ascii_case("b") {
            return None;
        }
        if let Ok(num) = trimmed.parse::<usize>() {
            if (1..=ops.len()).contains(&num) {
                return Some(ops[num - 1]);
            }
        }
        println!(
            "{RED}✖ Invalid choice. Enter 1–{} or 'b' to go back.{RESET}",
            ops.len()
        );
    }
}

fn print_history(history: &[ConversionRecord]) {
    println!("\n{CYAN}════════════════════════════════════════════{RESET}");
    println!("{BOLD}Conversion History ({} total){RESET}", history.len());
    println!("{CYAN}────────────────────────────────────────────{RESET}");

    if history.is_empty() {
        println!("{DIM}No conversions recorded yet.{RESET}");
    } else {
        for (idx, rec) in history.iter().enumerate() {
            println!(
                "  {CYAN}#{:<2}{RESET} [{:<11}] {BOLD}{:.2} {}{RESET} → {GREEN}{BOLD}{:.2} {}{RESET}",
                idx + 1,
                rec.category,
                rec.input,
                rec.from_unit,
                rec.output,
                rec.to_unit
            );
        }
    }

    println!("{CYAN}════════════════════════════════════════════{RESET}\n");
}

fn read_value(label: &str) -> Option<f64> {
    let input = prompt(label);
    match input.trim().parse::<f64>() {
        Ok(num) if num.is_finite() => Some(num),
        _ => {
            println!("{RED}✖ Invalid number. Please enter a valid numeric value.{RESET}\n");
            None
        }
    }
}

fn prompt(text: &str) -> String {
    print!("{YELLOW}{text}{RESET}");
    io::stdout().flush().expect("Failed to flush stdout");

    let mut input = String::new();
    io::stdin()
        .read_line(&mut input)
        .expect("Failed to read line");
    input
}