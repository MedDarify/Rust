//! A small CSV reader and writer.

/// Splits text into rows of cells. Understands "quoted, cells" and doubled quotes.
pub fn parse(text: &str) -> Vec<Vec<String>> {
    let (mut rows, mut row, mut cell, mut quoted) = (vec![], vec![], String::new(), false);
    let mut chars = text.trim_start_matches('\u{feff}').chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '"' if quoted && chars.peek() == Some(&'"') => {
                cell.push('"');
                chars.next();
            }
            '"' => quoted = !quoted,
            ',' if !quoted => row.push(std::mem::take(&mut cell).trim().to_string()),
            '\n' if !quoted => {
                row.push(std::mem::take(&mut cell).trim().to_string());
                rows.push(std::mem::take(&mut row));
            }
            '\r' if !quoted => {}
            c => cell.push(c),
        }
    }
    row.push(cell.trim().to_string());
    rows.push(row);
    rows.retain(|r| r.iter().any(|c| !c.is_empty()));
    rows
}

/// One line of cells. A cell that a spreadsheet would run as a formula gets a leading quote mark.
pub fn line(cells: &[String]) -> String {
    let mut out = cells
        .iter()
        .map(|c| {
            let c = if c.starts_with(['=', '+', '-', '@']) && c.parse::<f64>().is_err() { format!("'{c}") } else { c.clone() };
            if c.contains([',', '"', '\n', '\r']) { format!("\"{}\"", c.replace('"', "\"\"")) } else { c }
        })
        .collect::<Vec<_>>()
        .join(",");
    out.push('\n');
    out
}

/// "129.50" or "$1,299" as cents.
pub fn cents(s: &str) -> Option<i64> {
    let n: f64 = s.replace(['$', ','], "").trim().parse().ok()?;
    (n.is_finite() && (0.0..=10_000_000.0).contains(&n)).then(|| (n * 100.0).round() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_quotes_and_blank_lines() {
        let r = parse("sku,name\r\nA1,\"Mug, \"\"big\"\"\"\n\nA2,Pan");
        assert_eq!(r, vec![vec!["sku", "name"], vec!["A1", "Mug, \"big\""], vec!["A2", "Pan"]]);
    }

    #[test]
    fn writes_safely() {
        assert_eq!(line(&["=SUM(A1)".into(), "-5".into(), "a,b".into()]), "'=SUM(A1),-5,\"a,b\"\n");
    }

    #[test]
    fn reads_money() {
        assert_eq!(cents("$1,299.50"), Some(129_950));
        assert_eq!(cents("free"), None);
        assert_eq!(cents("-3"), None);
    }
}
