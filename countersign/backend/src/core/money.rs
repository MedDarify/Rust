/// 1848000 becomes "$18,480" and 11950 becomes "$119.50".
pub fn usd(cents: i64) -> String {
    let abs = cents.unsigned_abs();
    let whole = group(abs / 100);
    let sign = if cents < 0 { "-" } else { "" };
    match abs % 100 {
        0 => format!("{sign}${whole}"),
        rest => format!("{sign}${whole}.{rest:02}"),
    }
}

/// Whole dollars, for amounts that are estimates.
pub fn usd_round(cents: i64) -> String {
    usd((cents as f64 / 100.0).round() as i64 * 100)
}

/// 1200 becomes "1,200".
pub fn group(n: u64) -> String {
    let s = n.to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    out
}

/// Percent change from `before` to `now`, or None when there is nothing to compare with.
pub fn change(now: i64, before: i64) -> Option<f64> {
    (before != 0).then(|| ((now - before) as f64 / before as f64 * 1000.0).round() / 10.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_money() {
        assert_eq!(usd(1_848_000), "$18,480");
        assert_eq!(usd(11_950), "$119.50");
        assert_eq!(usd(-5), "-$0.05");
        assert_eq!(usd_round(123_456), "$1,235");
        assert_eq!(group(1_000_000), "1,000,000");
    }

    #[test]
    fn change_needs_a_base() {
        assert_eq!(change(110, 100), Some(10.0));
        assert_eq!(change(5, 0), None);
    }
}
