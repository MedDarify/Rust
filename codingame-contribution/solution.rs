use std::collections::{HashMap, HashSet};
use std::io::{self, BufRead};

struct Borrow {
    owner: String,
    exclusive: bool,
    created: usize,
}

fn check(program: &[Vec<String>]) -> String {
    // The last line that names each variable or reference.
    let mut last_use: HashMap<&str, usize> = HashMap::new();
    for (i, line) in program.iter().enumerate() {
        for name in &line[1..] {
            last_use.insert(name, i);
        }
    }

    let mut moved: HashSet<&str> = HashSet::new();
    let mut borrows: HashMap<&str, Borrow> = HashMap::new();

    for (i, line) in program.iter().enumerate() {
        let command = line[0].as_str();
        let name = line[1].as_str();
        if command == "new" {
            continue;
        }

        // Access through a reference: only writing can fail.
        if let Some(borrow) = borrows.get(name) {
            if command == "write" && !borrow.exclusive {
                return format!("{} READONLY", i + 1);
            }
            continue;
        }

        if moved.contains(name) {
            return format!("{} MOVED", i + 1);
        }

        let only_reads = command == "read" || command == "borrow";
        let conflict = borrows.iter().any(|(reference, b)| {
            b.owner == name
                && b.created < i
                && last_use[reference] > i
                && (b.exclusive || !only_reads)
        });
        if conflict {
            return format!("{} BORROWED", i + 1);
        }

        match command {
            "move" => {
                moved.insert(name);
            }
            "borrow" | "borrow_mut" => {
                borrows.insert(
                    &line[2],
                    Borrow {
                        owner: name.to_string(),
                        exclusive: command == "borrow_mut",
                        created: i,
                    },
                );
            }
            _ => {}
        }
    }
    "OK".to_string()
}

fn main() {
    let mut lines = io::stdin().lock().lines().map(|l| l.unwrap());
    let n: usize = lines.next().unwrap().trim().parse().unwrap();
    let program: Vec<Vec<String>> = lines
        .take(n)
        .map(|l| l.split_whitespace().map(String::from).collect())
        .collect();
    println!("{}", check(&program));
}
