//! A score from 0 (normal) to 100 (very odd) for a new order, with the reasons.

pub struct Facts<'a> {
    pub total_cents: i64,
    /// Average order in this store.
    pub usual_cents: i64,
    pub past_orders: i64,
    pub past_refunds: i64,
    pub express: bool,
    pub ship_city: &'a str,
    pub home_city: &'a str,
}

pub fn score(f: &Facts) -> (i32, Vec<String>) {
    let mut points = 0;
    let mut why = Vec::new();
    let mut add = |p: i32, reason: String| {
        points += p;
        why.push(reason);
    };
    if f.usual_cents > 0 && f.total_cents >= f.usual_cents * 3 {
        add(35, format!("{}x the usual order size", f.total_cents / f.usual_cents));
    }
    if f.past_orders == 0 {
        add(20, "First order from this customer".into());
    }
    if f.express {
        add(15, "Fastest shipping chosen".into());
    }
    if !f.home_city.is_empty() && f.ship_city != f.home_city {
        add(20, format!("Ships to {}, customer is in {}", f.ship_city, f.home_city));
    }
    if f.past_refunds >= 2 {
        add(15, format!("{} refunds before", f.past_refunds));
    }
    (points.min(100), why)
}

#[cfg(test)]
mod tests {
    use super::*;

    const REGULAR: Facts = Facts { total_cents: 8000, usual_cents: 9000, past_orders: 6, past_refunds: 0, express: false, ship_city: "Lyon", home_city: "Lyon" };

    #[test]
    fn a_regular_is_fine() {
        assert_eq!(score(&REGULAR), (0, vec![]));
    }

    #[test]
    fn a_big_rushed_first_order_is_not() {
        let (points, why) = score(&Facts { total_cents: 61_200, past_orders: 0, express: true, ship_city: "Reno", ..REGULAR });
        assert_eq!(points, 90);
        assert_eq!(why.len(), 4);
    }
}
