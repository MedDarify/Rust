//! What each agent looks for and what it proposes. No database here: facts go in,
//! a proposal comes out, so every rule can be tested.
use super::forecast;
use super::money::{group, usd, usd_round};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub const KINDS: [&str; 5] = ["stock", "pricing", "care", "risk", "catalog"];

/// The guardrails a person set for one agent.
#[derive(Clone, Debug)]
pub struct Rules {
    pub auto_approve: bool,
    pub amount_limit: i64,
    pub percent_limit: i32,
    pub min_confidence: i32,
}

/// One line of the guardrail list on a slip.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Check {
    pub label: String,
    pub value: String,
    pub pass: bool,
}

fn check(pass: bool, label: impl Into<String>, value: impl Into<String>) -> Check {
    Check { label: label.into(), value: value.into(), pass }
}

#[derive(Clone, Debug)]
pub struct Proposal {
    pub kind: &'static str,
    pub title: String,
    pub summary: String,
    pub subject: Option<Uuid>,
    pub urgent: bool,
    pub amount: i64,
    pub impact: i64,
    pub confidence: i32,
    pub payload: Value,
    pub checks: Vec<Check>,
    pub reasoning: Vec<String>,
}

impl Proposal {
    pub fn fits(&self) -> bool {
        self.checks.iter().all(|c| c.pass)
    }

    /// An agent acts alone only when it is allowed to and every check passes.
    pub fn runs_alone(&self, rules: &Rules) -> bool {
        rules.auto_approve && self.fits()
    }
}

#[derive(Clone, Debug)]
pub struct Item {
    pub id: Uuid,
    pub name: String,
    pub category: String,
    pub supplier: String,
    pub price: i64,
    pub cost: i64,
    pub on_hand: i32,
    pub inbound: i32,
    pub lead_days: i32,
    pub rival: Option<(String, i64)>,
    /// 14 days of units sold, oldest first.
    pub daily: Vec<i32>,
}

fn margin_pct(price: i64, cost: i64, fee_bps: i32) -> i64 {
    if price <= 0 {
        return 0;
    }
    (price - cost - price * fee_bps as i64 / 10_000) * 100 / price
}

/// Days of extra stock kept on top of the supplier's lead time.
const SAFETY_DAYS: f64 = 4.0;
/// A reorder should last this long after it lands.
const TARGET_DAYS: f64 = 30.0;

pub fn stock(i: &Item, rules: &Rules) -> Option<Proposal> {
    let pace = forecast::pace(&i.daily);
    let shelf = forecast::cover_days(i.on_hand, pace)?;
    let coming = forecast::cover_days(i.on_hand + i.inbound, pace)?;
    let lead = i.lead_days as f64;
    if coming >= lead + SAFETY_DAYS {
        return None;
    }
    let need = pace * (lead + TARGET_DAYS) - (i.on_hand + i.inbound) as f64;
    let step = if need >= 200.0 { 50.0 } else { 10.0 };
    let qty = ((need / step).ceil() * step).max(step) as i32;
    let amount = qty as i64 * i.cost;
    let gap = (lead - shelf).max(0.0);
    let impact = (gap * pace * i.price as f64) as i64;
    let confidence = forecast::confidence(&i.daily);
    let after = (i.on_hand + i.inbound + qty) as f64 / pace - lead;
    let margin = margin_pct(i.price, i.cost, 0);
    let days = shelf.floor() as i64;
    let day_word = if days == 1 { "day" } else { "days" };
    Some(Proposal {
        kind: "reorder",
        title: format!("Reorder {} units of {}", group(qty as u64), i.name),
        summary: if gap > 0.0 {
            format!("Sells out in {days} {day_word} and {} needs {} days to deliver. Signing today keeps the gap to {} days.", i.supplier, i.lead_days, gap.ceil())
        } else {
            format!("{days} {day_word} of stock left and {} needs {} days to deliver. Signing now avoids a gap.", i.supplier, i.lead_days)
        },
        subject: Some(i.id),
        urgent: shelf < lead,
        amount,
        impact,
        confidence,
        payload: json!({ "quantity": qty, "unit_cost_cents": i.cost, "supplier": i.supplier, "lead_days": i.lead_days }),
        checks: vec![
            check(amount <= rules.amount_limit, format!("Order under your {} limit", usd(rules.amount_limit)), usd(amount)),
            check(confidence >= rules.min_confidence, format!("Forecast at least {}% sure", rules.min_confidence), format!("{confidence}%")),
            check(margin >= 40, "Margin stays above 40%", format!("{margin}%")),
            check(after <= 60.0, "No more than 60 days of stock on arrival", format!("{} days", after.round())),
        ],
        reasoning: vec![
            format!("{} sold {} in the last 7 days and {} in the 7 before.", i.name, i.daily[7..].iter().sum::<i32>(), i.daily[..7].iter().sum::<i32>()),
            format!("That is about {pace:.1} a day, with recent days counting more."),
            format!("{} on the shelf{} last {days} {day_word}.", group(i.on_hand.max(0) as u64), if i.inbound > 0 { format!(" (and {} on the way)", i.inbound) } else { String::new() }),
            format!("{} needs {} days, so {qty} units cover the wait and {} days after.", i.supplier, i.lead_days, TARGET_DAYS as i32),
        ],
    })
}

pub fn pricing(i: &Item, rules: &Rules, fee_bps: i32) -> Option<Proposal> {
    let pace = forecast::pace(&i.daily);
    let confidence = forecast::confidence(&i.daily);
    let (to, title, summary, impact, why) = match &i.rival {
        Some((rival, price)) if *price * 100 < i.price * 98 && *price > 0 => {
            // Assumption, shown to the reader: 3 in 10 buyers go to the cheaper shop.
            let at_risk = (pace * 7.0 * 0.3 * *price as f64) as i64;
            (
                *price,
                format!("Match {} on {}", usd(*price), i.name),
                format!("{rival} sells it for {}, you ask {}. Matching protects about {} a week.", usd(*price), usd(i.price), usd_round(at_risk)),
                at_risk,
                format!("If 3 in 10 buyers pick the cheaper shop, {} a week is at risk.", usd_round(at_risk)),
            )
        }
        _ => {
            let cover = forecast::cover_days(i.on_hand, pace)?;
            if cover < 120.0 {
                return None;
            }
            // 15% off, ending in a whole dollar.
            let to = ((i.price as f64 * 0.85) / 100.0).round() as i64 * 100;
            let tied_up = i.on_hand as i64 * i.cost;
            (
                to,
                format!("Drop {} to {}", i.name, usd(to)),
                format!("{} days of stock hold {} of your cash. A lower price moves it sooner.", group(cover as u64), usd_round(tied_up)),
                (pace * 30.0 * 0.5 * to as f64) as i64,
                "Selling half as many again each month is a normal result for 15% off.".into(),
            )
        }
    };
    if to >= i.price || to <= 0 {
        return None;
    }
    let cut = (i.price - to) * 100 / i.price;
    let margin = margin_pct(to, i.cost, fee_bps);
    Some(Proposal {
        kind: "price",
        title,
        summary,
        subject: Some(i.id),
        urgent: false,
        amount: i.price - to,
        impact,
        confidence,
        payload: json!({ "from_cents": i.price, "to_cents": to }),
        checks: vec![
            check(cut <= rules.percent_limit as i64, format!("Cut of {}% or less", rules.percent_limit), format!("{cut}%")),
            check(margin >= 30, "Margin after fees above 30%", format!("{margin}%")),
            check(confidence >= rules.min_confidence, format!("At least {}% sure", rules.min_confidence), format!("{confidence}%")),
        ],
        reasoning: vec![
            format!("{} sells about {pace:.1} a day at {}.", i.name, usd(i.price)),
            why,
            format!("At {} you keep {margin}% after the average channel fee.", usd(to)),
        ],
    })
}

#[derive(Clone, Debug)]
pub struct Refund {
    pub request: Uuid,
    pub order: Uuid,
    pub number: String,
    pub customer: String,
    pub reason: String,
    pub note: String,
    pub amount: i64,
    pub order_left: i64,
    pub shipped: bool,
    pub past_orders: i64,
    pub past_refunds: i64,
    pub spent: i64,
}

pub fn care(r: &Refund, rules: &Rules) -> Proposal {
    let confidence = (92 - r.past_refunds as i32 * 9 - if r.past_orders <= 1 { 8 } else { 0 }).clamp(45, 95);
    let over = r.amount - rules.amount_limit;
    Proposal {
        kind: "refund",
        title: format!("Refund {} to {}", usd(r.amount), r.customer),
        summary: format!(
            "{} on order {}.{}",
            r.reason,
            r.number,
            if over > 0 { format!(" This is {} over the limit for refunds without you.", usd(over)) } else { String::new() }
        ),
        subject: Some(r.request),
        urgent: false,
        amount: r.amount,
        impact: r.spent,
        confidence,
        payload: json!({ "amount_cents": r.amount, "order_id": r.order, "order_number": r.number, "reason": r.reason, "note": r.note }),
        checks: vec![
            check(r.amount <= rules.amount_limit, format!("Refund under your {} limit", usd(rules.amount_limit)), usd(r.amount)),
            check(r.amount <= r.order_left, "Not more than was paid", usd(r.order_left)),
            check(r.shipped, "Order has shipped", if r.shipped { "Yes" } else { "No" }),
            check(r.past_refunds < 3, "Fewer than 3 refunds in 90 days", r.past_refunds.to_string()),
            check(confidence >= rules.min_confidence, format!("At least {}% sure", rules.min_confidence), format!("{confidence}%")),
        ],
        reasoning: vec![
            format!("{} wrote: \u{201c}{}\u{201d}", r.customer, r.note),
            format!("{} orders and {} spent in this store so far.", r.past_orders, usd_round(r.spent)),
            format!("{} refunds in the last 90 days.", r.past_refunds),
        ],
    }
}

#[derive(Clone, Debug)]
pub struct OddOrder {
    pub id: Uuid,
    pub number: String,
    pub customer: String,
    pub total: i64,
    pub risk: i32,
    pub why: Vec<String>,
}

/// Orders at or above this score are worth a question.
pub const RISKY: i32 = 60;

pub fn risk(o: &OddOrder, rules: &Rules) -> Option<Proposal> {
    if o.risk < RISKY {
        return None;
    }
    Some(Proposal {
        kind: "hold",
        title: format!("Hold order {}", o.number),
        summary: format!("{} from {}. {}.", usd(o.total), o.customer, o.why.join(". ")),
        subject: Some(o.id),
        urgent: true,
        amount: o.total,
        impact: o.total,
        confidence: o.risk,
        payload: json!({ "order_number": o.number, "score": o.risk }),
        checks: vec![
            check(o.total <= rules.amount_limit, format!("Order under your {} limit", usd(rules.amount_limit)), usd(o.total)),
            check(o.risk >= rules.min_confidence, format!("Risk score of {} or more", rules.min_confidence), o.risk.to_string()),
        ],
        reasoning: o.why.iter().map(|w| format!("{w}.")).chain(["A held order does not ship until someone releases it.".to_string()]).collect(),
    })
}

/// Words a customer can use, made from what the catalog already says.
pub fn describe(i: &Item) -> String {
    let made = match i.category.as_str() {
        "Kitchen" => "Made for daily cooking and easy to wash.",
        "Wear" => "Cut to layer, soft from the first wear, and simple to care for.",
        "Camp" => "Packs small, stands up to weather, and works as well at home.",
        _ => "Made to be used every day and to last.",
    };
    format!("{}. {made} Supplied by {} and in stock now, with free returns for 30 days.", i.name, i.supplier)
}

pub fn catalog_text(i: &Item, words: usize, rules: &Rules) -> Option<Proposal> {
    if words >= 12 {
        return None;
    }
    let text = describe(i);
    Some(catalog(
        "describe",
        format!("Write a description for {}", i.name),
        format!("The page says {words} words. Shoppers and search need more to go on."),
        Some(i.id),
        json!({ "description": text }),
        vec![format!("The current text has {words} words."), "The draft uses only facts already in your catalog.".into(), format!("Draft: \u{201c}{text}\u{201d}")],
        rules,
    ))
}

pub fn catalog_sizes(missing: &[(Uuid, String)], rules: &Rules) -> Option<Proposal> {
    let n = missing.len();
    if n == 0 {
        return None;
    }
    let names: Vec<_> = missing.iter().map(|m| m.1.as_str()).collect();
    Some(catalog(
        "size_guide",
        format!("Add the size guide to {n} {}", if n == 1 { "product" } else { "products" }),
        format!("{} {} clothing without a size guide.", names.join(", "), if n == 1 { "is" } else { "are" }),
        None,
        json!({ "product_ids": missing.iter().map(|m| m.0).collect::<Vec<_>>(), "names": names }),
        vec!["Every item in Wear should show the size guide.".into(), format!("{n} do not: {}.", names.join(", "))],
        rules,
    ))
}

fn catalog(kind: &'static str, title: String, summary: String, subject: Option<Uuid>, payload: Value, reasoning: Vec<String>, rules: &Rules) -> Proposal {
    let confidence = 90;
    Proposal {
        kind,
        title,
        summary,
        subject,
        urgent: false,
        amount: 0,
        impact: 0,
        confidence,
        payload,
        checks: vec![
            check(true, "Changes no price and no stock", "Yes"),
            check(confidence >= rules.min_confidence, format!("At least {}% sure", rules.min_confidence), format!("{confidence}%")),
        ],
        reasoning,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RULES: Rules = Rules { auto_approve: true, amount_limit: 500_000, percent_limit: 15, min_confidence: 70 };

    fn item() -> Item {
        Item { id: Uuid::nil(), name: "Enamel mug".into(), category: "Kitchen".into(), supplier: "Brightwell".into(), price: 2400, cost: 800, on_hand: 40, inbound: 0, lead_days: 9, rival: None, daily: vec![10; 14] }
    }

    #[test]
    fn reorders_when_the_shelf_ends_before_the_supplier() {
        let p = stock(&item(), &RULES).unwrap();
        assert!(p.urgent);
        // 10 a day for 9 + 30 days, less the 40 on the shelf, rounded up to 50s.
        assert_eq!(p.payload["quantity"], 350);
        assert_eq!(p.amount, 280_000);
        // 5 days without stock at 10 x $24.
        assert_eq!(p.impact, 120_000);
        assert!(p.fits() && p.runs_alone(&RULES));
    }

    #[test]
    fn stock_on_the_way_counts() {
        assert!(stock(&Item { inbound: 200, ..item() }, &RULES).is_none());
        assert!(stock(&Item { on_hand: 500, ..item() }, &RULES).is_none());
        assert!(stock(&Item { daily: vec![0; 14], ..item() }, &RULES).is_none());
    }

    #[test]
    fn a_big_order_waits_for_a_person() {
        let p = stock(&item(), &Rules { amount_limit: 100_000, ..RULES }).unwrap();
        assert!(!p.fits());
        assert!(!p.runs_alone(&RULES));
    }

    #[test]
    fn never_runs_alone_when_switched_off() {
        let off = Rules { auto_approve: false, ..RULES };
        let p = stock(&item(), &off).unwrap();
        assert!(p.fits() && !p.runs_alone(&off));
    }

    #[test]
    fn matches_a_cheaper_shop_only() {
        let cheaper = Item { on_hand: 400, rival: Some(("Pinecrest".into(), 2200)), ..item() };
        let p = pricing(&cheaper, &RULES, 500).unwrap();
        assert_eq!(p.payload["to_cents"], 2200);
        assert!(p.fits());
        assert!(pricing(&Item { rival: Some(("Pinecrest".into(), 2500)), ..cheaper.clone() }, &RULES, 500).is_none());
    }

    #[test]
    fn a_price_below_the_margin_floor_does_not_fit() {
        let deep = Item { cost: 1700, rival: Some(("Pinecrest".into(), 2100)), ..item() };
        assert!(!pricing(&deep, &RULES, 500).unwrap().fits());
    }

    #[test]
    fn slow_stock_gets_a_lower_price() {
        let slow = Item { on_hand: 300, daily: vec![1; 14], ..item() };
        assert_eq!(pricing(&slow, &RULES, 500).unwrap().payload["to_cents"], 2000);
    }

    #[test]
    fn refunds_over_the_limit_wait() {
        let r = Refund { request: Uuid::nil(), order: Uuid::nil(), number: "#FW-1".into(), customer: "Ada".into(), reason: "Arrived damaged".into(), note: "Cracked".into(), amount: 14_200, order_left: 14_200, shipped: true, past_orders: 6, past_refunds: 0, spent: 112_000 };
        let rules = Rules { amount_limit: 10_000, ..RULES };
        let p = care(&r, &rules);
        assert!(!p.fits());
        assert!(p.summary.contains("$42 over"));
        assert!(care(&Refund { amount: 9_000, ..r.clone() }, &rules).fits());
        assert!(!care(&Refund { amount: 9_000, order_left: 5_000, ..r }, &rules).fits());
    }

    #[test]
    fn only_odd_orders_are_held() {
        let o = OddOrder { id: Uuid::nil(), number: "#FW-2".into(), customer: "Ben".into(), total: 61_200, risk: 90, why: vec!["First order".into()] };
        assert!(risk(&o, &RULES).unwrap().fits());
        assert!(risk(&OddOrder { risk: 40, ..o }, &RULES).is_none());
    }

    #[test]
    fn catalog_asks_only_when_something_is_missing() {
        assert!(catalog_sizes(&[], &RULES).is_none());
        assert!(catalog_text(&item(), 30, &RULES).is_none());
        assert!(catalog_text(&item(), 3, &RULES).unwrap().payload["description"].as_str().unwrap().split(' ').count() >= 12);
    }
}
