use std::collections::HashMap;

// 1. Multiple Match Arms & Basic Designators (`ident`, `expr`, `literal`)
macro_rules! log_event {
    () => {
        println!("[LOG] Empty event");
    };
    ($msg:literal) => {
        println!("[LOG] {}", $msg);
    };
    ($level:ident => $val:expr) => {
        println!("[{}] {:?} = {:?}", stringify!($level), stringify!($val), $val);
    };
}

// 2. Repetitions: `*` (0 or more), `+` (1 or more), `?` (optional trailing comma)
macro_rules! map {
    ( $( $key:expr => $val:expr ),* $(,)? ) => {
        {
            let mut m = HashMap::new();
            $( m.insert($key, $val); )*
            m
        }
    };
}

macro_rules! sum_all {
    ( $( $x:expr ),+ $(,)? ) => {
        {
            let mut total = 0;
            $( total += $x; )+
            total
        }
    };
}

// 3. Struct & Method Generation (`ident`, `ty`, `vis`)
macro_rules! define_model {
    (
        $vis:vis struct $name:ident {
            $( $field:ident : $t:ty ),+ $(,)?
        }
    ) => {
        #[derive(Debug, Clone, PartialEq)]
        $vis struct $name {
            $( pub $field: $t, )+
        }

        impl $name {
            pub fn print_fields(&self) {
                println!("Model {}:", stringify!($name));
                $(
                    println!("  - {}: {:?}", stringify!($field), self.$field);
                )+
            }
        }
    };
}

// 4. Block, Statement & Pattern Designators (`stmt`, `block`, `pat`)
macro_rules! run_if_matches {
    ($target:expr, $pattern:pat $( if $guard:expr )? => $body:block) => {
        match $target {
            $pattern $( if $guard )? => $body,
            _ => println!("Pattern did not match"),
        }
    };
}

macro_rules! exec_statements {
    ( $( $s:stmt );+ $(;)? ) => {
        $( $s )+
    };
}

// 5. Recursive Macro & Token Tree (`tt`)
macro_rules! count_tts {
    () => { 0usize };
    ($head:tt $( $tail:tt )*) => {
        1usize + count_tts!( $( $tail )* )
    };
}

// 6. Hygiene Demonstration (variables inside a macro do not collide with caller scope)
macro_rules! double_with_temp {
    ($x:expr) => {
        {
            let temp = $x;
            temp * 2
        }
    };
}

// 7. Macro Export & Local Scoping (`#[macro_export]`, `$crate`)
#[macro_export]
macro_rules! create_vec {
    ( $( $elem:expr ),* $(,)? ) => {
        {
            let mut v = ::std::vec::Vec::new();
            $( v.push($elem); )*
            v
        }
    };
}

define_model! {
    pub struct LabSample {
        code: String,
        p2o5: f64,
        moisture: f64,
    }
}

fn main() {
    // 1. Multiple arms & designators (`ident`, `expr`, `literal`)
    log_event!();
    log_event!("System initialized");
    let current_p2o5 = 46.5;
    log_event!(INFO => current_p2o5);

    // 2. Repetitions (`*`, `+`, `?`)
    let empty_scores: HashMap<&str, i32> = map!();
    let scores = map! {
        "P2O5" => 46,
        "H2O"  => 2,
        "Cd"   => 15,
    };
    let total = sum_all!(10, 20, 30, 40);
    println!("Empty map: {:?} | Scores: {:?} | Sum: {}", empty_scores, scores, total);

    // 3. Generated struct & impl (`ident`, `ty`, `vis`)
    let sample = LabSample {
        code: String::from("DAP-2026-01"),
        p2o5: 46.5,
        moisture: 1.2,
    };
    sample.print_fields();

    // 4. `pat`, `block`, and `stmt` designators
    let reading: Option<f64> = Some(46.5);
    run_if_matches!(reading, Some(val) if val >= 46.0 => {
        println!("Valid reading: {}", val);
    });

    exec_statements! {
        let a = 5;
        let b = a * 3;
        println!("Executed statements result: {}", b);
    }

    // 5. Recursive macro with `tt`
    let token_count = count_tts!(alpha 123 "hello" { x + y });
    println!("Token trees counted: {}", token_count);

    // 6. Macro hygiene (`temp` outside does not conflict with `temp` inside)
    let temp = 100;
    let doubled = double_with_temp!(21);
    println!("Caller temp: {} (unchanged), Doubled result: {}", temp, doubled);

    // 7. Exported macro & built-in helper macros (`file!`, `line!`, `concat!`, `env!`)
    let items = create_vec![1, 2, 3, 4];
    println!(
        "{} | Built-in info -> file: {}, line: {}, pkg: {:?}",
        concat!("Created vec: ", "OK"),
        file!(),
        line!(),
        option_env!("CARGO_PKG_NAME")
    );
    println!("Items: {:?}", items);
}