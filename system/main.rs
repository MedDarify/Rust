use std::collections::HashMap;
use std::fmt;

use comfy_table::modifiers::UTF8_ROUND_CORNERS;
use comfy_table::presets::{UTF8_FULL, UTF8_FULL_CONDENSED};
use comfy_table::{Attribute, Cell, CellAlignment, Color, Table};
use console::{style, Term};
use dialoguer::theme::ColorfulTheme;
use dialoguer::{Input, Select};

struct Role {
    id: u32,
    name: String,
    description: String,
}

struct Department {
    id: u32,
    name: String,
    description: String,
    admin: User,
    manager: User,
    product_owner: User,
    roles: Vec<Role>,
}

struct Task {
    id: u32,
    title: String,
    description: String,
    status: String,
    assigned_by: User,
    assigned_to: User,
}

struct User {
    id: u32,
    firstname: String,
    lastname: String,
    username: String,
    password: String,
    email: String,
    phone: String,
    age: u32,
    role: Vec<Role>,
    tasks: Vec<Task>,
}

struct Company {
    id: u32,
    name: String,
    description: String,
    departments: Vec<Department>,
}

fn print_banner() {
    let banner = r#"
     ____  _             _       _             
    |  _ \| |           | |     | |            
    | |_) | |_   _  __ _| | __ _| |_ ___  _ __ 
    |  _ <| | | | |/ _` | |/ _` | __/ _ \| '__|
    | |_) | | |_| | (_| | | (_| | || (_) | |   
    |____/|_|\__,_|\__, |_|\__,_|\__\___/|_|   
                    __/ |                      
                   |___/                       
    "#;
    println!("{}", style(banner).cyan().bold());
}

fn main() {
    print_banner();
}