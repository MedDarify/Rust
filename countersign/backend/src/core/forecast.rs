//! How fast a product sells, and what that means for the shelf.

/// Units a day. The last 7 days count for more than the 7 before them.
/// `daily` is 14 days of sales, oldest first.
pub fn pace(daily: &[i32]) -> f64 {
    let (old, new) = daily.split_at(daily.len().saturating_sub(7));
    let avg = |d: &[i32]| if d.is_empty() { 0.0 } else { d.iter().sum::<i32>() as f64 / d.len() as f64 };
    if old.is_empty() { avg(new) } else { avg(new) * 0.65 + avg(old) * 0.35 }
}

/// How many days the shelf lasts. None means it is not selling at all.
pub fn cover_days(units: i32, pace: f64) -> Option<f64> {
    (pace > 0.01).then(|| units.max(0) as f64 / pace)
}

/// 0 to 100: steadier sales make a surer forecast.
pub fn confidence(daily: &[i32]) -> i32 {
    let n = daily.len().max(1) as f64;
    let mean = daily.iter().sum::<i32>() as f64 / n;
    if mean < 0.05 {
        return 40;
    }
    let var = daily.iter().map(|&d| (d as f64 - mean).powi(2)).sum::<f64>() / n;
    (97.0 - var.sqrt() / mean * 28.0).clamp(45.0, 97.0) as i32
}

/// Units on the shelf at the end of each day, from today. `arrivals` is (day, units).
pub fn shelf(on_hand: i32, pace: f64, arrivals: &[(i64, i32)], days: i64) -> Vec<i32> {
    let mut left = on_hand as f64;
    (0..=days)
        .map(|day| {
            if day > 0 {
                left = (left - pace).max(0.0);
            }
            left += arrivals.iter().filter(|a| a.0 == day).map(|a| a.1 as f64).sum::<f64>();
            left.round() as i32
        })
        .collect()
}

/// The next `days` of sales from the last weeks, with a low and a high guess.
pub fn revenue(daily: &[i64], days: usize) -> (i64, i64, i64) {
    let recent = &daily[daily.len().saturating_sub(28)..];
    if recent.is_empty() {
        return (0, 0, 0);
    }
    let n = recent.len() as f64;
    let mean = recent.iter().sum::<i64>() as f64 / n;
    let sd = (recent.iter().map(|&d| (d as f64 - mean).powi(2)).sum::<f64>() / n).sqrt();
    let last7 = &recent[recent.len().saturating_sub(7)..];
    let now = last7.iter().sum::<i64>() as f64 / last7.len() as f64;
    let mid = (mean * 0.4 + now * 0.6) * days as f64;
    let spread = sd * (days as f64).sqrt() * 1.28; // about 80% of outcomes
    (mid as i64, (mid - spread).max(0.0) as i64, (mid + spread) as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recent_sales_weigh_more() {
        let rising = [2, 2, 2, 2, 2, 2, 2, 10, 10, 10, 10, 10, 10, 10];
        let p = pace(&rising);
        assert!(p > 6.0 && p < 10.0, "{p}");
    }

    #[test]
    fn nothing_sold_has_no_cover() {
        assert_eq!(cover_days(50, pace(&[0; 14])), None);
        assert_eq!(cover_days(50, 10.0), Some(5.0));
    }

    #[test]
    fn steady_sales_are_surer() {
        assert!(confidence(&[5; 14]) > confidence(&[0, 12, 1, 9, 0, 14, 0, 3, 11, 0, 2, 13, 0, 5]));
    }

    #[test]
    fn shelf_never_goes_below_zero_and_takes_arrivals() {
        let s = shelf(10, 4.0, &[(5, 100)], 6);
        assert_eq!(s, [10, 6, 2, 0, 0, 100, 96]);
    }

    #[test]
    fn revenue_range_is_in_order() {
        let (mid, low, high) = revenue(&[100, 120, 90, 130, 110, 105, 95, 140], 7);
        assert!(low < mid && mid < high);
        assert_eq!(revenue(&[], 7), (0, 0, 0));
    }
}
