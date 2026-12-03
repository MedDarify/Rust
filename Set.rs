use std::collections::HashSet;

fn main() {
    let mut fruits: HashSet<String> = HashSet::new();

    // 1. insert() - add elements (duplicates are ignored)
    fruits.insert(String::from("Apple"));
    fruits.insert(String::from("Banana"));
    fruits.insert(String::from("Apple")); // duplicate, will not be added twice

    println!("fruits = {:?}", fruits);

    // 2. len() - number of unique elements
    println!("Length of fruits = {}", fruits.len());

    // 3. contains() - check if an element exists
    println!("Contains Apple? {}", fruits.contains("Apple"));
    println!("Contains Mango? {}", fruits.contains("Mango"));

    // 4. iter() - iterate over elements
    println!("\n--- Iterating over fruits ---");
    for fruit in fruits.iter() {
        println!("{}", fruit);
    }

    // 5. clone() - create an independent copy of the HashSet
    let fruits_backup = fruits.clone();

    // 6. remove() - remove an element
    fruits.remove("Banana");
    println!("\nfruits after remove = {:?}", fruits);
    println!("Cloned backup = {:?}", fruits_backup);

    // 7. Set operations (union, intersection, difference)
    let tropical: HashSet<String> = HashSet::from([
        String::from("Apple"),
        String::from("Mango"),
        String::from("Pineapple"),
    ]);

    let common: HashSet<_> = fruits.intersection(&tropical).collect();
    let all_fruits: HashSet<_> = fruits.union(&tropical).collect();
    let only_in_fruits: HashSet<_> = fruits.difference(&tropical).collect();

    println!("\nIntersection: {:?}", common);
    println!("Union: {:?}", all_fruits);
    println!("Difference: {:?}", only_in_fruits);
}