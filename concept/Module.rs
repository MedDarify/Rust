mod user_service {
    #[derive(Debug)]
    pub struct User {
        pub id: u32,
        pub username: String,
        role: String,
    }

    pub fn create_user(id: u32, username: &str) -> User {
        User {
            id,
            username: String::from(username),
            role: String::from("Member"),
        }
    }

    pub fn greet_user(user: &User) {
        println!(
            "Welcome, {} (ID: {}, Role: {})!",
            user.username, user.id, user.role
        );
    }

    fn internal_audit_log(action: &str) {
        println!("[AUDIT] {}", action);
    }

    pub mod permissions {
        pub fn can_edit_thresholds(is_admin: bool) -> bool {
            super::internal_audit_log("Checked threshold edit permission");
            is_admin
        }
    }
}

use user_service::permissions::can_edit_thresholds;

fn main() {
    let user = user_service::create_user(1, "Mdarify");
    println!("Created struct: {:?}", user);
    println!("Username: {}", user.username);

    user_service::greet_user(&user);

    let allowed = can_edit_thresholds(true);
    println!("Can edit thresholds? {}", allowed);
}