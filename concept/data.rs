fn main() {
    let x = 2;
    let mut number = 1;
    number *= x;
    println!("Result : ==> {number}");

    let alphabet: char = 'q';
    println!("{}",alphabet);

    let x1: i32 = -200;
    let y: i32 = 200;

    println!("x = {}", x1);
    println!("y = {}", y);

    let x: u32 = 300;
    println!("x = {}", x);

    let x: f32 = 3.1;
    let y: f64 = 45.0000031;

    println!("x = {}", x);
    println!("y = {}", y);

    let flag1: bool = true;
    let flag2: bool = false;

    println!("flag1 = {}", flag1);
    println!("flag2 = {}", flag2);

    let decimal: f32 = 64.31;
    let integer = decimal as u16;

    println!("decimal = {}", decimal);
    println!("integer = {}", integer);

    if decimal > 25.0 {
        println!("{} : number 1", decimal)
    }
    else {
        println!("{} : number 2", decimal)
    }

    let mut number = 0;
    
    // infinite loop starts here
    loop {
        number += 1;
        println!("{}", number);
        
        if number >= 10 {
            // exit the loop
            break;
        }
    }

    let mut counter = 1;

    // usage of while loop
    while counter < 6 {
        println!("{}", counter);
        
        counter += 1;
    }
} 