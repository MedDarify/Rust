fn main() {
    
    let numbers = [1,3,4,5,6];
    let mut i = 0;
    while i < 5 {
        println!("number : {}", numbers[i]);
        i += 1;
    }
    let numbers: [i32; 5] = [1, 2, 3, 4, 5];
    
    println!("Array of numbers = {:?}", numbers);

    // initialization of array with default values
    let numbers: [i32; 5] = [3; 5];
    
    println!("Array of numbers = {:?}", numbers);
    // an array without data type
    let a = [5, 4, 3, 2, 1];
    
    // an array with data type and size
    let b: [i32; 5] = [1, 2, 3, 4, 5];
    
    // an array with default values
    let c = [3; 5];
    
    println!("a = {:?}", a);
    println!("b = {:?}", b);
    println!("c = {:?}", c);
    // create a mutable array in rust
    let mut numbers2: [i32; 5] = [1, 2, 3, 4, 5];
    numbers2[1] = 90;
    println!("mutable array = {:?}", numbers2);

    //slice method
    let slice = &numbers2[1..3];
    
    println!("array = {:?}", numbers);
    println!("slice = {:?}", slice);

    let slice2 = &numbers[..3];

    println!("array = {:?}", numbers);
    println!("slice2 = {:?}", slice2);

    let slice3 = &numbers[..];

    println!("array = {:?}", numbers);
    println!("slice = {:?}", slice3);
    let mut mountain_heights = ("Everest", 8848, "Fishtail", 6993);
    
    println!("Original tuple = {:?}", mountain_heights);
    
    // change 3rd and 4th element of a mutable tuple
    mountain_heights.2 = "Lhotse";
    mountain_heights.3 = 8516;
    
    println!("Changed tuple = {:?}", mountain_heights);
    let mixture = ("Hello, World!", 16, 2.71828);
    
    // destructuring a tuple
    let (message, number, float) = mixture;
    
    println!("message = {}", message);
    println!("number = {}", number);
    println!("float = {}", float);
}