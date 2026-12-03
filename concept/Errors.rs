use std::fs::File;

fn main() {
    // =========================================================
    // 1. Unrecoverable Errors (`panic!` & Out-of-Bounds)
    // =========================================================
    println!("=== 1. Unrecoverable Errors ===");
    println!("Hello, World!");

    // Example 1: Explicit panic! macro (uncomment to crash)
    // panic!("Crash");

    // Example 2: Out-of-bounds access
    let numbers = [1, 2, 3];
    println!("Valid index value = {}", numbers[2]);
    // Uncommenting the line below causes a compile/runtime panic (index out of bounds):
    // println!("unknown index value = {}", numbers[3]);

    // =========================================================
    // 2. Recoverable Errors (`Result<T, E>`)
    // =========================================================
    println!("\n=== 2. Recoverable Errors (Result<T, E>) ===");
    let data_result = File::open("data.txt");

    // Using `match` to handle Ok(T) and Err(E) gracefully without panicking here
    match data_result {
        Ok(file) => println!("Data file: {:?}", file),
        Err(error) => println!("Problem opening the data file: {:?}", error),
    }

    // Note: In the tutorial's version, `Err(error)` calls `panic!(...)`:
    // let data_file = match File::open("data.txt") {
    //     Ok(file) => file,
    //     Err(error) => panic!("Problem opening the data file: {:?}", error),
    // };
    // println!("Data file: {:?}", data_file);

    // =========================================================
    // 3. The `Option<T>` Enum (`Some(T)` and `None`)
    // =========================================================
    println!("\n=== 3. The Option<T> Enum ===");
    let text = "Hello, World!";

    // Example A: Index 15 is out of range -> returns `None`
    let character_option_15 = text.chars().nth(15);
    let character_15 = match character_option_15 {
        None => "empty".to_string(),
        Some(c) => c.to_string(),
    };
    println!("Character at index 15 is {}", character_15); // empty

    // Example B: Index 11 exists -> returns `Some('d')`
    let character_option_11 = text.chars().nth(11);
    let character_11 = match character_option_11 {
        None => "empty".to_string(),
        Some(c) => c.to_string(),
    };
    println!("Character at index 11 is {}", character_11); // d
}