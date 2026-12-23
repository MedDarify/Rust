use std::collections::HashMap;
use std::io::{self, BufRead};

fn calculate(x: f64, y: f64) -> f64 {
    x * y
}

fn next_non_empty_line<I>(lines: &mut I) -> Result<Option<String>, String>
where
    I: Iterator<Item = io::Result<String>>,
{
    for line_res in lines {
        let line = line_res.map_err(|e| format!("Read error: {e}"))?;
        let trimmed = line.trim();
        if !trimmed.is_empty() {
            return Ok(Some(trimmed.to_string()));
        }
    }
    Ok(None)
}

fn run() -> Result<HashMap<String, i32>, String> {
    let stdin = io::stdin();
    let mut lines = stdin.lock().lines();

    let count_line = next_non_empty_line(&mut lines)?
        .ok_or_else(|| "Missing line count on stdin".to_string())?;
    let n: usize = count_line
        .parse()
        .map_err(|_| format!("Invalid line count: {count_line}"))?;

    let mut data: HashMap<String, i32> = HashMap::with_capacity(n);
    let mut entries: Vec<(String, f64)> = Vec::with_capacity(n);

    for _ in 0..n {
        let line = next_non_empty_line(&mut lines)?
            .ok_or_else(|| format!("Expected {n} data lines, hit EOF early"))?;

        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() != 2 {
            return Err(format!("Invalid input: {line}"));
        }

        let key = parts[0].to_string();
        let value: i32 = parts[1]
            .parse()
            .map_err(|_| format!("Invalid number: {}", parts[1]))?;

        data.insert(key.clone(), value);
        let score = calculate(value as f64, 1.5);
        entries.push((key, score));
    }

    let total: f64 = entries.iter().map(|(_, score)| *score).sum();
    println!("Entries ({}): {:?}", entries.len(), entries);
    println!("Map ({}): {:?}", data.len(), data);
    println!("Total: {total:.2}");

    Ok(data)
}

fn main() {
    let data = match run() {
        Ok(result) => result,
        Err(e) => {
            eprintln!("Error: {e}");
            std::process::exit(1);
        }
    };
    println!("Final Map ({}): {:?}", data.len(), data);
}