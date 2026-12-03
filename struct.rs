#[derive(Debug)]
#[allow(dead_code)]
struct User {
    id: u32,
    username: String,
    firstname: String,
    lastname: String,
    email: String,
    weight: i32,
    height: i32,
}

fn add(a: i32, b: i32) -> i32 {
    let sum = a + b;
    return sum;
}

fn main() {
    let user = User {
        id: 1,
        username: String::from("Mdarify"),
        firstname: String::from("Mohamed"),
        lastname: String::from("Darify"),
        email: String::from("mdarify@gmail.com"),
        weight: 72,
        height: 172,
    };

    println!("{:?}", user);
    println!("function result  {}", add(user.weight, user.height));
}