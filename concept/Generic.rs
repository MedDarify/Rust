use std::collections::HashMap;
use std::fmt::Debug;

#[derive(Debug)]
struct Registry<K, V> {
    title: String,
    items: HashMap<K, V>,
}

fn print_registry<K: Debug, V: Debug>(registry: &Registry<K, V>) {
    println!("{}: {:?}", registry.title, registry.items);
}

fn main() {
    let mut numbers: HashMap<i32, &str> = HashMap::new();
    numbers.insert(1, "One");
    numbers.insert(2, "Two");

    let number_registry = Registry {
        title: String::from("Numbers"),
        items: numbers,
    };
    print_registry(&number_registry);

    let mut language_codes: HashMap<&str, &str> = HashMap::new();
    language_codes.insert("EN", "English");
    language_codes.insert("NE", "Nepali");

    let language_registry = Registry {
        title: String::from("Language Codes"),
        items: language_codes,
    };
    print_registry(&language_registry);
}