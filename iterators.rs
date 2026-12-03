fn main() {
    let numbers = vec![1, 2, 3, 4, 5, 6];

    // 1. iter() - borrows each element immutably (&i32); `numbers` remains usable afterward
    println!("--- iter() ---");
    for n in numbers.iter() {
        print!("{} ", n);
    }
    println!();

    // 2. Adapters (lazy): filter() + map() -> Consumer: collect()
    let even_squares: Vec<i32> = numbers
        .iter()
        .filter(|&&n| n % 2 == 0)
        .map(|&n| n * n)
        .collect();
    println!("Even squares = {:?}", even_squares); // [4, 16, 36]

    // 3. enumerate() - pairs each item with its index
    println!("\n--- enumerate() ---");
    for (index, value) in numbers.iter().enumerate() {
        println!("Index {}: {}", index, value);
    }

    // 4. Common consumers: sum(), find(), any(), all()
    let total: i32 = numbers.iter().sum();
    let first_gt_three = numbers.iter().find(|&&n| n > 3);
    let has_five = numbers.iter().any(|&n| n == 5);
    let all_positive = numbers.iter().all(|&n| n > 0);

    println!("\nSum = {}", total);
    println!("First > 3 = {:?}", first_gt_three); // Some(4)
    println!("Has 5? {}, All positive? {}", has_five, all_positive);

    // 5. iter_mut() - borrows each element mutably (&mut i32) to modify in place
    let mut scores = vec![10, 20, 30];
    for score in scores.iter_mut() {
        *score += 5;
    }
    println!("\nModified scores = {:?}", scores); // [15, 25, 35]

    // 6. into_iter() - takes ownership of elements (consumes `scores`)
    let owned_doubled: Vec<i32> = scores.into_iter().map(|s| s * 2).collect();
    println!("Owned doubled = {:?}", owned_doubled); // [30, 50, 70]
    // println!("{:?}", scores); // Compile error: `scores` was moved by into_iter()
}