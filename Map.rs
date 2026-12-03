use std::collections::HashMap;

fn main() {
    let mut fruits: HashMap<i32, String> = HashMap::new();

    // insert values in a hashmap
    fruits.insert(1, String::from("Apple"));
    fruits.insert(2, String::from("Banana"));

    println!("fruits before remove operation = {:?}", fruits);

    // 1. values() - iterate over values
    println!("\n--- Values ---");
    for fruit in fruits.values() {
        println!("{}", fruit);
    }

    // 2. keys() - iterate over keys
    println!("\n--- Keys ---");
    for key in fruits.keys() {
        println!("Key: {}", key);
    }

    // 3. iter() - iterate over key-value entries
    println!("\n--- Entries (iter) ---");
    for (key, value) in fruits.iter() {
        println!("{} => {}", key, value);
    }

    // 4. contains_key() - check if a key exists
    println!("\nContains key 1? {}", fruits.contains_key(&1));
    println!("Contains key 99? {}", fruits.contains_key(&99));

    // 5. clone() - create an independent copy of the HashMap
    let fruits_backup = fruits.clone();
    println!("Cloned backup = {:?}", fruits_backup);

    // remove value in a hashmap
    fruits.remove(&1);
    println!("\nfruits after remove operation = {:?}", fruits);

    // insert a new key-value pair
    fruits.insert(3, String::from("Mango"));
    println!("After update = {:?}", fruits);

    // 6. len() - print the number of elements in the hashmap
    println!("Length of fruits = {}", fruits.len());
    println!("Length of cloned backup = {}", fruits_backup.len());
}