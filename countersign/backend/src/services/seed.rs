//! Sample data: a made-up shop with ten weeks of orders, so every page has something to show.
//! The numbers come from a fixed random sequence, so two runs look alike.
use super::{agents as runner, stores as store_service};
use crate::config::Config;
use crate::db;
use crate::core::agents as rules;
use crate::core::{forecast, secrets};
use crate::entities::*;
use crate::error::Result;
use chrono::{DateTime, Duration, Timelike, Utc};
use sea_orm::*;
use serde_json::json;
use uuid::Uuid;

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn unit(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }
    fn below(&mut self, n: usize) -> usize {
        (self.unit() * n as f64) as usize
    }
    fn chance(&mut self, p: f64) -> bool {
        self.unit() < p
    }
    /// Picks an index, weighted.
    fn pick(&mut self, weights: &[f64]) -> usize {
        let mut x = self.unit() * weights.iter().sum::<f64>();
        for (i, w) in weights.iter().enumerate() {
            x -= w;
            if x <= 0.0 {
                return i;
            }
        }
        weights.len() - 1
    }
}

/// name, category, drawing, colour, price, cost, supplier, lead days, share of sales, days of stock to leave
type Spec = (&'static str, &'static str, &'static str, &'static str, i64, i64, &'static str, i32, f64, f64);
#[rustfmt::skip]
const PRODUCTS: [Spec; 24] = [
    ("Trail wool socks",      "Wear",    "socks",    "#C8553D",  2200,   700, "Norrland Mill",     9, 9.0,   4.3),
    ("Enamel mug",            "Kitchen", "mug",      "#2F6B9A",  1800,   540, "Brightwell Enamel", 12, 8.5,  24.0),
    ("Beeswax candle",        "Home",    "candle",   "#E0A83E",  2800,   850, "Hive & Wick",       7, 7.0,  38.0),
    ("Steel water bottle",    "Camp",    "bottle",   "#4B7F6B",  3400,  1150, "Brightwell Enamel", 14, 6.5,   9.0),
    ("Ribbed beanie",         "Wear",    "beanie",   "#7A5C99",  3200,  1000, "Norrland Mill",     9, 6.0,  45.0),
    ("Field notebook",        "Home",    "notebook", "#A0522D",  1600,   420, "Papermoor",         6, 6.0, 190.0),
    ("Canvas tote",           "Home",    "tote",     "#C9A66B",  3800,  1200, "Dockside Canvas",  10, 5.0,  33.0),
    ("Cast iron pan",         "Kitchen", "pan",      "#3C4247",  7900,  3100, "Forge Eleven",     21, 4.0,  17.0),
    ("Linen apron",           "Kitchen", "apron",    "#6E8B74",  5400,  1900, "Dockside Canvas",  10, 3.5,  52.0),
    ("Camp lantern",          "Camp",    "lantern",  "#D9782D",  6800,  2700, "Lumen Works",      16, 3.5,   7.0),
    ("Wool blanket",          "Home",    "blanket",  "#8C3B3B", 14900,  6200, "Norrland Mill",    18, 3.0,  40.0),
    ("Pour-over kettle",      "Kitchen", "kettle",   "#2B2F33",  9600,  3900, "Forge Eleven",     21, 3.0,  60.0),
    ("Waxed day pack",        "Camp",    "pack",     "#5B6B3A", 16800,  7100, "Dockside Canvas",  15, 2.4,  36.0),
    ("Quilted vest",          "Wear",    "vest",     "#35506B", 12900,  5200, "Norrland Mill",    18, 2.2,  44.0),
    ("Stoneware bowl set",    "Kitchen", "bowl",     "#B08968",  6400,  2400, "Kiln Street",      14, 3.0,  29.0),
    ("Pine soap bar",         "Home",    "soap",     "#5F8A5B",   900,   220, "Hive & Wick",       7, 6.0,  70.0),
    ("Flannel shirt",         "Wear",    "shirt",    "#A23E48",  8800,  3300, "Norrland Mill",    18, 2.6,  58.0),
    ("Folding camp stool",    "Camp",    "stool",    "#9C6B3F",  5200,  2100, "Lumen Works",      16, 1.6, 170.0),
    ("Oak serving board",     "Kitchen", "board",    "#B5834B",  4600,  1700, "Kiln Street",      14, 2.2,  47.0),
    ("Leather key loop",      "Home",    "loop",     "#7B4A2B",  1900,   480, "Papermoor",         6, 3.4,  90.0),
    ("Rain shell",            "Wear",    "jacket",   "#1F7A6D", 18900,  8200, "Norrland Mill",    18, 1.6,  62.0),
    ("Two-person tarp",       "Camp",    "tarp",     "#6B7F3F", 11200,  4800, "Lumen Works",      16, 1.2,  55.0),
    ("Wool throw pillow",     "Home",    "pillow",   "#B5654A",  4900,  1800, "Norrland Mill",     9, 1.4, 240.0),
    ("Fire starter kit",      "Camp",    "match",    "#C4442E",  2400,   700, "Lumen Works",      16, 3.2,  31.0),
];
/// A cheaper shop for some products.
const RIVALS: [(&str, &str, i64); 3] = [("Linen apron", "Harbor Supply", 4900), ("Pour-over kettle", "Kettle & Co", 8200), ("Canvas tote", "Harbor Supply", 3500)];

const FIRST: [&str; 28] = ["Amira", "Ben", "Chloe", "Dario", "Elif", "Farah", "Gus", "Hana", "Ivan", "Jonas", "Kemi", "Lina", "Marco", "Nadia", "Omar", "Priya", "Quinn", "Rosa", "Sami", "Tess", "Umar", "Vera", "Will", "Ximena", "Yara", "Zeke", "Ines", "Noah"];
const LAST: [&str; 24] = ["Adler", "Bright", "Costa", "Dunne", "Eriksen", "Farouk", "Greene", "Haddad", "Ito", "Jensen", "Kaya", "Lopez", "Meyer", "Novak", "Okafor", "Patel", "Reyes", "Silva", "Tran", "Usman", "Vogel", "Walsh", "Young", "Zidane"];
const CITIES: [&str; 14] = ["Portland", "Austin", "Denver", "Chicago", "Boston", "Seattle", "Toronto", "Atlanta", "Brooklyn", "San Diego", "Minneapolis", "Nashville", "Montreal", "Oakland"];
const REASONS: [(&str, &str); 5] = [
    ("Arrived damaged", "It was cracked when I opened the box. I can send a photo."),
    ("Wrong size", "Runs smaller than I expected, I need one size up."),
    ("Arrived late", "It came a week after the date you gave me, so I bought another one."),
    ("Not as described", "The colour is quite different from the picture."),
    ("Changed my mind", "I ordered two by mistake, sorry."),
];

const DAYS: i64 = 70;

async fn insert_all<A>(db: &impl ConnectionTrait, rows: Vec<A>) -> Result<(), DbErr>
where
    A: ActiveModelTrait + Send,
{
    // Postgres takes at most 65,535 values in one statement.
    let mut rows = rows.into_iter().peekable();
    while rows.peek().is_some() {
        let chunk: Vec<A> = rows.by_ref().take(1500).collect();
        <A::Entity as EntityTrait>::insert_many(chunk).exec_without_returning(db).await?;
    }
    Ok(())
}

/// Fills an empty store. The caller checks that it has no products yet.
pub async fn fill(tx: &DatabaseTransaction, store: &stores::Model) -> Result<()> {
    let mut rng = Rng(0x5EED_C0DE_2026);
    let now = Utc::now();
    let sid = store.id;

    // Places to sell. One of them is broken, so there is something to fix.
    let have: Vec<channels::Model> = channels::Entity::find().filter(channels::Column::StoreId.eq(sid)).all(tx).await?;
    let mut channel_ids = Vec::new();
    for (kind, _, _) in store_service::CHANNELS {
        if let Some(c) = have.iter().find(|c| c.kind == kind) {
            channel_ids.push(c.id);
            continue;
        }
        let mut c = store_service::channel(sid, kind).expect("known channel");
        if kind == "tiktok" {
            c.status = Set("error".into());
            c.error = Set(Some("The sign-in to TikTok Shop ran out. Sync again to renew it.".into()));
            c.last_sync_at = Set(Some(now - Duration::hours(9)));
        } else {
            c.last_sync_at = Set(Some(now - Duration::minutes(4)));
        }
        channel_ids.push(c.insert(tx).await?.id);
    }

    let ids: Vec<Uuid> = PRODUCTS.iter().map(|_| Uuid::new_v4()).collect();
    let people = 420;
    let customer_ids: Vec<Uuid> = (0..people).map(|_| Uuid::new_v4()).collect();
    let customer_city: Vec<&str> = (0..people).map(|_| CITIES[rng.below(CITIES.len())]).collect();
    insert_all(tx, (0..people).map(|i| {
        let (f, l) = (FIRST[i % FIRST.len()], LAST[(i / FIRST.len() * 5 + i) % LAST.len()]);
        customers::ActiveModel {
            id: Set(customer_ids[i]),
            store_id: Set(sid),
            name: Set(format!("{f} {l}")),
            email: Set(format!("{}.{}{}@example.com", f.to_lowercase(), l.to_lowercase(), i)),
            city: Set(customer_city[i].into()),
            note: Set(String::new()),
            marketing_ok: Set(i % 3 != 0),
            created_at: Set(now - Duration::days(DAYS + (i as i64 % 200))),
        }
    }).collect::<Vec<_>>()).await?;

    // Orders, day by day. Regulars come back; wholesale buys in bulk.
    let weights: Vec<f64> = PRODUCTS.iter().map(|p| p.8).collect();
    let hours = [1., 0.6, 0.4, 0.3, 0.3, 0.5, 1., 2., 3., 4., 5., 5.5, 6., 5.5, 5., 5., 5.5, 6., 7., 8., 8.5, 7., 4.5, 2.5];
    let (mut order_rows, mut item_rows, mut request_rows, mut traffic_rows) = (vec![], vec![], vec![], vec![]);
    let mut sold = vec![[0i32; 14]; PRODUCTS.len()];
    let mut placed: Vec<DateTime<Utc>> = Vec::new();
    for ago in (0..DAYS).rev() {
        let growth = 1.0 + (DAYS - ago) as f64 / DAYS as f64 * 0.35;
        let day = now - Duration::days(ago);
        let weekend = if matches!(day.format("%u").to_string().as_str(), "6" | "7") { 1.25 } else { 1.0 };
        let n = (27.0 * growth * weekend * (0.85 + rng.unit() * 0.3)) as usize;
        for _ in 0..n {
            // Any moment in the 24 hours that end `ago` days from now, busier in the evening.
            let back = loop {
                let m = rng.below(1440) as i64;
                let t = now - Duration::days(ago) - Duration::minutes(m);
                if rng.unit() < hours[t.hour() as usize] / 8.5 {
                    break t;
                }
            };
            placed.push(back);
        }
        let orders = n as i32;
        let checkouts = (orders as f64 / (0.68 + rng.unit() * 0.06)) as i32;
        let carts = (checkouts as f64 / (0.52 + rng.unit() * 0.08)) as i32;
        let views = (carts as f64 / (0.13 + rng.unit() * 0.03)) as i32;
        traffic_rows.push(traffic::ActiveModel {
            id: Set(Uuid::new_v4()), store_id: Set(sid), day: Set(day.date_naive()),
            sessions: Set((views as f64 * (1.5 + rng.unit() * 0.2)) as i32), views: Set(views), carts: Set(carts), checkouts: Set(checkouts),
        });
    }
    placed.sort();
    let mut number = store.next_order;
    for at in placed {
        let age = now - at;
        let channel = rng.pick(&[46.0, 24.0, 14.0, 9.0, 3.0]);
        // A third of the people place most of the orders.
        let who = if rng.chance(0.62) { rng.below(people / 3) } else { rng.below(people - 12) };
        let oid = Uuid::new_v4();
        let mut total = 0;
        let mut seen = Vec::new();
        for _ in 0..1 + rng.pick(&[55.0, 30.0, 15.0]) {
            let p = rng.pick(&weights);
            if seen.contains(&p) {
                continue;
            }
            seen.push(p);
            let qty = if channel == 4 { 6 + rng.below(8) as i32 } else { 1 + rng.pick(&[78.0, 17.0, 5.0]) as i32 };
            let unit = if channel == 4 { PRODUCTS[p].4 * 6 / 10 } else { PRODUCTS[p].4 };
            total += unit * qty as i64;
            let d = age.num_days();
            if d < 14 {
                sold[p][13 - d as usize] += qty;
            }
            item_rows.push(order_items::ActiveModel { id: Set(Uuid::new_v4()), store_id: Set(sid), order_id: Set(oid), product_id: Set(ids[p]), qty: Set(qty), unit_cents: Set(unit) });
        }
        let shipped = age > Duration::hours(30) || (age > Duration::hours(14) && rng.chance(0.6));
        let old = age > Duration::days(5);
        let refunded = old && rng.chance(0.034);
        let cancelled = !refunded && old && rng.chance(0.012);
        let back = if refunded { if rng.chance(0.6) { total } else { total / 2 } } else { 0 };
        let shipped_at = (shipped && !cancelled).then(|| at + Duration::hours(6 + rng.below(20) as i64));
        order_rows.push(orders::ActiveModel {
            id: Set(oid), store_id: Set(sid), number: Set(number), customer_id: Set(customer_ids[who]), channel_id: Set(channel_ids[channel]),
            status: Set(if cancelled { "cancelled" } else if back == total { "refunded" } else if shipped { "shipped" } else { "paid" }.into()),
            total_cents: Set(total), refunded_cents: Set(back), risk: Set(rng.below(22) as i32), risk_notes: Set(json!([])), express: Set(rng.chance(0.12)),
            ship_city: Set(customer_city[who].into()),
            tracking: Set(shipped_at.map(|_| format!("CS{:010}", rng.below(9_999_999_999)))),
            placed_at: Set(at), shipped_at: Set(shipped_at.map(|t| Ord::min(t, now))),
        });
        if refunded {
            let r = REASONS[rng.pick(&[34.0, 27.0, 18.0, 13.0, 8.0])];
            request_rows.push(refund_requests::ActiveModel {
                id: Set(Uuid::new_v4()), store_id: Set(sid), order_id: Set(oid), amount_cents: Set(back), reason: Set(r.0.into()), note: Set(r.1.into()),
                status: Set("approved".into()), created_at: Set(Ord::min(at + Duration::days(3 + rng.below(3) as i64), now - Duration::hours(1))),
            });
        }
        number += 1;
    }

    // Two orders that look wrong, and three people who want money back.
    for (who, total, why, minutes) in [
        (people - 3, 61_200i64, ["5x the usual order size", "First order from this customer", "Fastest shipping chosen"], 38i64),
        (people - 9, 44_700, ["4x the usual order size", "First order from this customer", "Ships to another city than the card"], 126),
    ] {
        let oid = Uuid::new_v4();
        let (p, qty) = if total == 61_200 { (3, 18) } else { (10, 3) };
        order_rows.push(orders::ActiveModel {
            id: Set(oid), store_id: Set(sid), number: Set(number), customer_id: Set(customer_ids[who]), channel_id: Set(channel_ids[0]), status: Set("paid".into()),
            total_cents: Set(total), refunded_cents: Set(0), risk: Set(if total == 61_200 { 86 } else { 72 }), risk_notes: Set(json!(why)), express: Set(total == 61_200),
            ship_city: Set("Reno".into()), tracking: Set(None), placed_at: Set(now - Duration::minutes(minutes)), shipped_at: Set(None),
        });
        item_rows.push(order_items::ActiveModel { id: Set(Uuid::new_v4()), store_id: Set(sid), order_id: Set(oid), product_id: Set(ids[p]), qty: Set(qty), unit_cents: Set(total / qty as i64) });
        number += 1;
    }
    let candidates: Vec<usize> = (0..order_rows.len())
        .filter(|&i| {
            let o = &order_rows[i];
            let age = now - *o.placed_at.as_ref();
            o.status.as_ref() == "shipped" && *o.refunded_cents.as_ref() == 0 && age > Duration::days(6) && age < Duration::days(16)
        })
        .collect();
    for (n, (low, high)) in [(14_000i64, 30_000i64), (3_000, 6_500), (8_000, 13_000)].into_iter().enumerate() {
        if let Some(&i) = candidates.iter().skip(n * 40).find(|&&i| (low..high).contains(order_rows[i].total_cents.as_ref())) {
            request_rows.push(refund_requests::ActiveModel {
                id: Set(Uuid::new_v4()), store_id: Set(sid), order_id: Set(*order_rows[i].id.as_ref()), amount_cents: Set(*order_rows[i].total_cents.as_ref()),
                reason: Set(REASONS[n].0.into()), note: Set(REASONS[n].1.into()), status: Set("open".into()), created_at: Set(now - Duration::minutes(12 + n as i64 * 50)),
            });
        }
    }

    let product_rows = PRODUCTS.iter().enumerate().map(|(i, p)| {
        let pace = forecast::pace(&sold[i]);
        let rival = RIVALS.iter().find(|r| r.0 == p.0);
        let mut row = products::ActiveModel {
            id: Set(ids[i]), store_id: Set(sid), sku: Set(format!("{}-{:03}", p.1[..2].to_uppercase(), 101 + i)), name: Set(p.0.into()), category: Set(p.1.into()),
            art: Set(p.2.into()), tint: Set(p.3.into()), price_cents: Set(p.4), cost_cents: Set(p.5), on_hand: Set((pace * p.9).round().max(3.0) as i32), inbound: Set(0),
            lead_days: Set(p.7), supplier: Set(p.6.into()), rival_name: Set(rival.map(|r| r.1.into())), rival_price_cents: Set(rival.map(|r| r.2)),
            has_size_guide: Set(p.1 == "Wear" && !matches!(p.2, "vest" | "shirt" | "jacket")), description: Set(String::new()), created_at: Set(now - Duration::days(200)),
        };
        row.description = Set(if matches!(p.2, "tarp" | "loop") {
            "Good quality. Ships fast.".into()
        } else {
            rules::describe(&rules::Item {
                id: ids[i], name: p.0.into(), category: p.1.into(), supplier: p.6.into(), price: p.4, cost: p.5, on_hand: 1, inbound: 0, lead_days: p.7, rival: None, daily: vec![],
            })
        });
        row
    }).collect::<Vec<_>>();
    insert_all(tx, product_rows).await?;
    insert_all(tx, order_rows).await?;
    insert_all(tx, item_rows).await?;
    insert_all(tx, request_rows).await?;
    insert_all(tx, traffic_rows).await?;

    // A week of work in the log, so the agent clock is not empty on the first day.
    let mut log_rows = Vec::new();
    #[rustfmt::skip]
    let chores = [
        ("stock", "Counted 24 shelves against sales"), ("stock", "Updated the 21-day stock forecast"), ("pricing", "Compared 24 prices with other shops"),
        ("pricing", "Checked margins after channel fees"), ("care", "Sorted new customer messages"), ("care", "Matched a refund request to its order"),
        ("risk", "Scored new orders"), ("risk", "Cleared an order that looked odd at first"), ("catalog", "Checked product pages for gaps"), ("catalog", "Checked pictures and size guides"),
    ];
    for minute in (20..7 * 1440).step_by(9) {
        let at = now - Duration::minutes(minute + rng.below(9) as i64);
        if rng.unit() > hours[at.hour() as usize] / 9.0 + 0.12 {
            continue;
        }
        let (agent, text) = chores[rng.pick(&[4., 3., 4., 3., 3., 2., 5., 2., 2., 1.])];
        log_rows.push(activities::ActiveModel {
            id: Set(Uuid::new_v4()), store_id: Set(sid), actor_kind: Set("agent".into()), actor: Set(agent.into()), action: Set("checked".into()), detail: Set(text.into()),
            link: Set(None), decision_id: Set(None), created_at: Set(at),
        });
    }
    insert_all(tx, log_rows).await?;

    insert_all(tx, [("Regulars", 5, 0i64, 0), ("Big spenders", 0, 60_000, 0), ("Gone quiet", 2, 0, 30)].map(|(name, orders, spend, quiet)| segments::ActiveModel {
        id: Set(Uuid::new_v4()), store_id: Set(sid), name: Set(name.into()), min_orders: Set(orders), min_spend_cents: Set(spend), quiet_days: Set(quiet), created_at: Set(now),
    }).into()).await?;

    let mut s = store.clone().into_active_model();
    s.next_order = Set(number);
    s.goal_cents = Set(3_400_000);
    s.update(tx).await?;
    Ok(())
}

/// Slips the team already dealt with, so the sample store has a past. All are too old to undo.
async fn history(tx: &DatabaseTransaction, sid: Uuid) -> Result<()> {
    #[derive(FromQueryResult)]
    struct Back {
        id: Uuid,
        number: i32,
        refunded_cents: i64,
        name: String,
    }
    struct Past {
        agent: &'static str,
        kind: &'static str,
        title: String,
        summary: String,
        subject: Option<Uuid>,
        amount: i64,
        impact: i64,
        payload: serde_json::Value,
        check: (&'static str, String, bool),
        by: &'static str,
        no: Option<&'static str>,
        hours: i64,
    }
    let now = Utc::now();
    let catalog = products::Entity::find().filter(products::Column::StoreId.eq(sid)).all(tx).await?;
    let find = |name: &str| catalog.iter().find(|p| p.name == name).expect("a sample product");
    let mut past = Vec::new();
    #[rustfmt::skip]
    let reorders = [("Beeswax candle", 200, 190, "Robin Vale", None), ("Enamel mug", 240, 310, "Mika Sol", None), ("Stoneware bowl set", 60, 330, "Robin Vale", None), ("Field notebook", 500, 150, "Jo Arden", Some("We still have months of these."))];
    for (n, (name, qty, hours, by, no)) in reorders.into_iter().enumerate() {
        let p = find(name);
        past.push(Past {
            agent: "stock", kind: "reorder", title: format!("Reorder {qty} units of {name}"), summary: format!("Was about to sell out before {} could deliver.", p.supplier), subject: Some(p.id),
            amount: qty as i64 * p.cost_cents, impact: qty as i64 * (p.price_cents - p.cost_cents) / 3, payload: json!({ "quantity": qty, "unit_cost_cents": p.cost_cents, "supplier": p.supplier, "lead_days": p.lead_days }),
            check: ("Forecast at least 70% sure", "81%".into(), true), by, no, hours,
        });
        if no.is_none() {
            let sent = now - Duration::hours(hours);
            purchase_orders::ActiveModel {
                id: Set(Uuid::new_v4()), store_id: Set(sid), number: Set(1003 - n as i32), product_id: Set(p.id), supplier: Set(p.supplier.clone()), qty: Set(qty), unit_cost_cents: Set(p.cost_cents),
                status: Set("received".into()), expected_at: Set(sent + Duration::days(p.lead_days as i64)), decision_id: Set(None), created_at: Set(sent),
            }.insert(tx).await?;
        }
    }
    #[rustfmt::skip]
    let prices = [("Ribbed beanie", 3400, 96, "Robin Vale", None), ("Stoneware bowl set", 6800, 220, "Mika Sol", None), ("Enamel mug", 2000, 260, "Robin Vale", None), ("Waxed day pack", 16800, 130, "Robin Vale", Some("Not before the holidays are over."))];
    for (name, from, hours, by, no) in prices {
        let p = find(name);
        let to = if no.is_some() { from - 1800 } else { p.price_cents };
        past.push(Past {
            agent: "pricing", kind: "price", title: format!("Drop {name} to {}", crate::core::money::usd(to)), summary: "Sold slower than planned, and the margin leaves room.".into(), subject: Some(p.id), amount: 0, impact: (from - to) * 40,
            payload: json!({ "from_cents": from, "to_cents": to }), check: ("Cut of 12% or less", format!("{}%", (from - to) * 100 / from), true), by, no, hours,
        });
    }
    for (name, hours) in [("Trail wool socks", 170), ("Ribbed beanie", 175)] {
        past.push(Past {
            agent: "catalog", kind: "size_guide", title: format!("Add a size guide to {name}"), summary: "People sent it back for its size.".into(), subject: Some(find(name).id), amount: 0, impact: 0, payload: json!({ "names": [name] }),
            check: ("At least 70% sure", "88%".into(), true), by: "Jo Arden", no: None, hours,
        });
    }
    let refunds: Vec<Back> = db::rows(
        tx,
        "SELECT o.id, o.number, o.refunded_cents, c.name FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.store_id = $1 AND o.refunded_cents > 0 AND o.placed_at BETWEEN now() - interval '20 days' AND now() - interval '5 days' ORDER BY o.placed_at DESC LIMIT 9",
        vec![sid.into()],
    ).await?;
    for (n, r) in refunds.into_iter().enumerate() {
        let alone = r.refunded_cents <= 7_500;
        let usd = crate::core::money::usd(r.refunded_cents);
        past.push(Past {
            agent: "care", kind: "refund", title: format!("Refund {usd} to {}", r.name), summary: "Asked within 30 days, with a clear reason.".into(), subject: None, amount: r.refunded_cents, impact: 0,
            payload: json!({ "amount_cents": r.refunded_cents, "order_id": r.id, "order_number": format!("#FG-{}", r.number), "reason": REASONS[[0, 2, 3][n % 3]].0, "note": REASONS[[0, 2, 3][n % 3]].1 }),
            check: ("Refund under your $75 limit", usd, alone), by: if alone { "Guardrails" } else { "Jo Arden" }, no: None, hours: 30 + n as i64 * 13,
        });
    }
    let (mut slips, mut lines) = (Vec::new(), Vec::new());
    for p in past {
        let (id, at) = (Uuid::new_v4(), now - Duration::hours(p.hours));
        let alone = p.by == "Guardrails";
        lines.push(activities::ActiveModel {
            id: Set(Uuid::new_v4()), store_id: Set(sid), actor_kind: Set(if alone { "agent" } else { "person" }.into()), actor: Set(if alone { p.agent } else { p.by }.into()),
            action: Set(if p.no.is_some() { "sent back" } else if alone { "acted" } else { "signed" }.into()), detail: Set(p.no.map_or(p.title.clone(), |why| format!("{}. {why}", p.title))),
            link: Set(Some(format!("/app/approvals?view=done&slip={id}"))), decision_id: Set(Some(id)), created_at: Set(at),
        });
        slips.push(decisions::ActiveModel {
            id: Set(id), store_id: Set(sid), agent: Set(p.agent.into()), kind: Set(p.kind.into()), title: Set(p.title), summary: Set(p.summary), subject_id: Set(p.subject), urgent: Set(false), amount_cents: Set(p.amount), impact_cents: Set(p.impact),
            confidence: Set(82), payload: Set(p.payload), checks: Set(json!([{ "label": p.check.0, "value": p.check.1, "pass": p.check.2 }])), reasoning: Set(json!(["This slip came with the sample data."])),
            status: Set(if p.no.is_some() { "rejected" } else if alone { "auto_approved" } else { "approved" }.into()), undo: Set(None), reject_reason: Set(p.no.map(Into::into)), decided_by: Set(Some(p.by.into())), decided_at: Set(Some(at)),
            created_at: Set(at - Duration::hours(3)),
        });
    }
    insert_all(tx, slips).await?;
    insert_all(tx, lines).await?;
    Ok(())
}

/// Makes the sample account on first start, when DEMO_PASSWORD is set.
pub async fn demo(db: &DatabaseConnection, config: &Config) -> Result<()> {
    let Some((email, password)) = config.demo.clone() else { return Ok(()) };
    if users::Entity::find().filter(users::Column::Email.eq(&email)).count(db).await? > 0 {
        return Ok(());
    }
    let hash = tokio::task::spawn_blocking(move || secrets::hash_password(&password)).await.expect("hashing does not panic");
    let tx = db.begin().await?;
    let user = users::ActiveModel { id: Set(Uuid::new_v4()), email: Set(email), name: Set("Robin Vale".into()), password_hash: Set(hash.clone()), created_at: Set(Utc::now()) }.insert(&tx).await?;
    let store = store_service::open(&tx, "Fernway Goods", user.id).await?;
    fill(&tx, &store).await?;
    for (name, email, role) in [("Mika Sol", "mika@fernway.test", "admin"), ("Jo Arden", "jo@fernway.test", "approver"), ("Lee Okoro", "lee@fernway.test", "viewer")] {
        // Same password as the sample account, so each role can be tried.
        let u = users::ActiveModel { id: Set(Uuid::new_v4()), email: Set(email.into()), name: Set(name.into()), password_hash: Set(hash.clone()), created_at: Set(Utc::now()) }.insert(&tx).await?;
        store_service::add_member(&tx, store.id, u.id, role).await?;
    }
    let mut s = stores::Entity::find_by_id(store.id).one(&tx).await?.expect("just made").into_active_model();
    s.onboarded = Set(true);
    s.plan = Set("growth".into());
    s.update(&tx).await?;
    history(&tx, store.id).await?;
    // Small refunds may run without a person.
    agents::Entity::update_many()
        .col_expr(agents::Column::AutoApprove, sea_orm::sea_query::Expr::value(true))
        .filter(agents::Column::StoreId.eq(store.id))
        .filter(agents::Column::Kind.is_in(["care"]))
        .exec(&tx)
        .await?;
    // Low enough that the bigger reorders go over it.
    agents::Entity::update_many()
        .col_expr(agents::Column::AmountLimitCents, sea_orm::sea_query::Expr::value(250_000i64))
        .filter(agents::Column::StoreId.eq(store.id))
        .filter(agents::Column::Kind.eq("stock"))
        .exec(&tx)
        .await?;
    tx.commit().await?;
    let r = runner::run(db, store.id, None).await?;
    tracing::info!(raised = r.raised, "sample store ready");
    Ok(())
}
