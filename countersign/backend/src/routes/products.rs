use crate::auth::Ctx;
use crate::core::{csv, forecast, money::usd, roles::Role};
use crate::db::rows;
use crate::entities::{activities, products, purchase_orders};
use crate::error::{self, Api, Body, Query, Result};
use crate::services::agents::daily_sales;
use crate::services::decisions as stock;
use crate::services::log::{self, Actor};
use crate::state::App;
use axum::extract::Path;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use sea_orm::prelude::DateTimeUtc;
use sea_orm::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/products", get(list).post(create))
        .route("/products/import", post(import))
        .route("/products/{id}", get(one).patch(update))
        .route("/products/{id}/reorder", post(reorder))
        .route("/purchase-orders", get(purchase_list))
        .route("/purchase-orders/{id}/{action}", post(purchase_act))
}

#[derive(Serialize)]
struct Row {
    #[serde(flatten)]
    product: products::Model,
    /// Units a day.
    pace: f64,
    cover_days: Option<f64>,
    /// low, over, out, still or fine
    state: &'static str,
    sold_14: i32,
    daily: Vec<i32>,
}

fn state(p: &products::Model, cover: Option<f64>) -> &'static str {
    match cover {
        _ if p.on_hand == 0 => "out",
        None => "still",
        Some(c) if c < p.lead_days as f64 + 4.0 => "low",
        Some(c) if c > 120.0 => "over",
        _ => "fine",
    }
}

fn dress(product: products::Model, daily: Vec<i32>) -> Row {
    let pace = forecast::pace(&daily);
    let cover_days = forecast::cover_days(product.on_hand, pace);
    Row { state: state(&product, cover_days), pace, cover_days, sold_14: daily.iter().sum(), daily, product }
}

#[derive(Deserialize)]
struct Filter {
    #[serde(default)]
    q: String,
}

async fn list(ctx: Ctx, Query(f): Query<Filter>) -> Api<Vec<Row>> {
    let mut find = products::Entity::find().filter(products::Column::StoreId.eq(ctx.store.id)).order_by_asc(products::Column::Name);
    let q = f.q.trim().to_lowercase();
    if !q.is_empty() {
        find = find.filter(Condition::any().add(products::Column::Name.contains(&q)).add(sea_orm::sea_query::Expr::cust_with_values("lower(name || ' ' || sku || ' ' || supplier) LIKE '%' || $1 || '%'", [q.clone()])));
    }
    let mut sold = daily_sales(&ctx.db, ctx.store.id, 14).await?;
    Ok(Json(find.all(&ctx.db).await?.into_iter().map(|p| {
        let daily = sold.remove(&p.id).unwrap_or_else(|| vec![0; 14]);
        dress(p, daily)
    }).collect()))
}

async fn find(ctx: &Ctx, id: Uuid) -> Result<products::Model> {
    products::Entity::find_by_id(id).filter(products::Column::StoreId.eq(ctx.store.id)).one(&ctx.db).await?.ok_or_else(|| error::missing("product"))
}

async fn one(ctx: Ctx, Path(id): Path<Uuid>) -> Api<Value> {
    #[derive(FromQueryResult, Serialize)]
    struct ByChannel {
        name: String,
        kind: String,
        units: i64,
        revenue_cents: i64,
        fee_cents: i64,
    }
    let p = find(&ctx, id).await?;
    let mut sold = daily_sales(&ctx.db, ctx.store.id, 56).await?;
    let long = sold.remove(&id).unwrap_or_else(|| vec![0; 56]);
    let row = dress(p, long[42..].to_vec());
    let channels: Vec<ByChannel> = rows(
        &ctx.db,
        "SELECT ch.name, ch.kind, sum(i.qty)::bigint AS units, sum(i.qty * i.unit_cents)::bigint AS revenue_cents, (sum(i.qty * i.unit_cents) * ch.fee_bps / 10000)::bigint AS fee_cents
         FROM order_items i JOIN orders o ON o.id = i.order_id JOIN channels ch ON ch.id = o.channel_id
         WHERE i.store_id = $1 AND i.product_id = $2 AND o.status <> 'cancelled' AND o.placed_at > now() - interval '30 days' GROUP BY ch.id ORDER BY revenue_cents DESC",
        vec![ctx.store.id.into(), id.into()],
    )
    .await?;
    let orders = purchase_orders::Entity::find()
        .filter(purchase_orders::Column::StoreId.eq(ctx.store.id))
        .filter(purchase_orders::Column::ProductId.eq(id))
        .order_by_desc(purchase_orders::Column::Number)
        .limit(10)
        .all(&ctx.db)
        .await?;
    let log = activities::Entity::find()
        .filter(activities::Column::StoreId.eq(ctx.store.id))
        .filter(activities::Column::Link.eq(format!("/app/products/{id}")))
        .order_by_desc(activities::Column::CreatedAt)
        .limit(12)
        .all(&ctx.db)
        .await?;
    // Deliveries on their expected day.
    let coming: Vec<(i64, i32)> = orders.iter().filter(|o| o.status == "sent").map(|o| (((o.expected_at - Utc::now()).num_hours() as f64 / 24.0).ceil().max(1.0) as i64, o.qty)).collect();
    let shelf = forecast::shelf(row.product.on_hand, row.pace, &coming, 28);
    Ok(Json(json!({ "product": row, "daily": long, "channels": channels, "purchase_orders": orders, "log": log, "shelf": shelf })))
}

#[derive(Deserialize)]
struct Input {
    sku: Option<String>,
    name: Option<String>,
    category: Option<String>,
    supplier: Option<String>,
    description: Option<String>,
    price_cents: Option<i64>,
    cost_cents: Option<i64>,
    on_hand: Option<i32>,
    lead_days: Option<i32>,
    has_size_guide: Option<bool>,
}

const CATEGORIES: [&str; 4] = ["Kitchen", "Home", "Wear", "Camp"];
const MAX_CENTS: i64 = 100_000_000;

fn text(v: String, field: &'static str, max: usize) -> Result<String> {
    let v = v.trim().to_string();
    if v.is_empty() || v.chars().count() > max { Err(error::field(field, format!("Fill this in, with up to {max} characters."))) } else { Ok(v) }
}

fn apply(p: &mut products::ActiveModel, b: Input) -> Result<()> {
    if let Some(v) = b.sku { p.sku = Set(text(v, "sku", 40)?.to_uppercase()); }
    if let Some(v) = b.name { p.name = Set(text(v, "name", 120)?); }
    if let Some(v) = b.supplier { p.supplier = Set(text(v, "supplier", 120)?); }
    if let Some(v) = b.description {
        if v.chars().count() > 4000 { return Err(error::field("description", "Use up to 4,000 characters.")); }
        p.description = Set(v.trim().into());
    }
    if let Some(v) = b.category {
        if !CATEGORIES.contains(&v.as_str()) { return Err(error::field("category", "Pick Kitchen, Home, Wear or Camp.")); }
        p.category = Set(v);
    }
    if let Some(v) = b.price_cents {
        if !(1..=MAX_CENTS).contains(&v) { return Err(error::field("price_cents", "Enter a price above zero.")); }
        p.price_cents = Set(v);
    }
    if let Some(v) = b.cost_cents {
        if !(0..=MAX_CENTS).contains(&v) { return Err(error::field("cost_cents", "Enter what you pay for one.")); }
        p.cost_cents = Set(v);
    }
    if let Some(v) = b.on_hand {
        if !(0..=10_000_000).contains(&v) { return Err(error::field("on_hand", "Enter how many you have, 0 or more.")); }
        p.on_hand = Set(v);
    }
    if let Some(v) = b.lead_days {
        if !(1..=365).contains(&v) { return Err(error::field("lead_days", "Enter 1 to 365 days.")); }
        p.lead_days = Set(v);
    }
    if let Some(v) = b.has_size_guide { p.has_size_guide = Set(v); }
    Ok(())
}

fn blank(store: Uuid) -> products::ActiveModel {
    products::ActiveModel {
        id: Set(Uuid::new_v4()), store_id: Set(store), sku: Set(String::new()), name: Set(String::new()), category: Set("Home".into()), art: Set("box".into()), tint: Set("#5F8A7A".into()),
        price_cents: Set(0), cost_cents: Set(0), on_hand: Set(0), inbound: Set(0), lead_days: Set(14), supplier: Set(String::new()), rival_name: Set(None), rival_price_cents: Set(None),
        has_size_guide: Set(false), description: Set(String::new()), created_at: Set(Utc::now()),
    }
}

async fn create(ctx: Ctx, Body(b): Body<Input>) -> Api<products::Model> {
    ctx.need(Role::Approver)?;
    if b.price_cents.is_none() { return Err(error::field("price_cents", "Enter a price above zero.")); }
    let need = |v: &Option<String>, f: &'static str| if v.is_none() { Err(error::field(f, "Fill this in.")) } else { Ok(()) };
    need(&b.name, "name")?;
    need(&b.sku, "sku")?;
    need(&b.supplier, "supplier")?;
    let mut p = blank(ctx.store.id);
    apply(&mut p, b)?;
    let p = p.insert(&ctx.db).await.map_err(|e| match e.sql_err() {
        Some(SqlErr::UniqueConstraintViolation(_)) => error::field("sku", "Another product already has this SKU."),
        _ => e.into(),
    })?;
    log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "added", format!("{} at {}", p.name, usd(p.price_cents)), Some(format!("/app/products/{}", p.id)), None).await?;
    Ok(Json(p))
}

async fn update(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<Input>) -> Api<products::Model> {
    ctx.need(Role::Approver)?;
    let old = find(&ctx, id).await?;
    let mut p = old.clone().into_active_model();
    apply(&mut p, b)?;
    let new = p.update(&ctx.db).await.map_err(|e| match e.sql_err() {
        Some(SqlErr::UniqueConstraintViolation(_)) => error::field("sku", "Another product already has this SKU."),
        _ => e.into(),
    })?;
    let mut what = Vec::new();
    if old.price_cents != new.price_cents { what.push(format!("price {} to {}", usd(old.price_cents), usd(new.price_cents))); }
    if old.on_hand != new.on_hand { what.push(format!("stock {} to {}", old.on_hand, new.on_hand)); }
    if old.cost_cents != new.cost_cents { what.push(format!("cost {} to {}", usd(old.cost_cents), usd(new.cost_cents))); }
    if what.is_empty() && old != new { what.push("details".into()); }
    if !what.is_empty() {
        log::write(&ctx.db, ctx.store.id, &Actor::from(&ctx), "changed", format!("{}: {}", new.name, what.join(", ")), Some(format!("/app/products/{id}")), None).await?;
    }
    Ok(Json(new))
}

#[derive(Deserialize)]
struct Import {
    csv: String,
}

/// Adds new SKUs and updates known ones. Reports each line it could not use.
async fn import(ctx: Ctx, Body(b): Body<Import>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    let table = csv::parse(&b.csv);
    let Some((head, lines)) = table.split_first() else { return Err(error::field("csv", "The file is empty.")) };
    if lines.len() > 5000 { return Err(error::field("csv", "Import up to 5,000 products at a time.")); }
    let head: Vec<String> = head.iter().map(|h| h.to_lowercase()).collect();
    let at = |name: &str| head.iter().position(|h| h == name);
    for need in ["sku", "name", "price"] {
        if at(need).is_none() { return Err(error::field("csv", format!("The first line needs a column called \u{201c}{need}\u{201d}."))); }
    }
    let (mut added, mut updated, mut problems) = (0, 0, Vec::<String>::new());
    let tx = ctx.db.begin().await?;
    for (n, line) in lines.iter().enumerate() {
        let cell = |name: &str| at(name).and_then(|i| line.get(i)).filter(|c| !c.is_empty()).cloned();
        let money = |name: &str| cell(name).map(|c| csv::cents(&c).unwrap_or(-1));
        let whole = |name: &str| cell(name).map(|c| c.replace(',', "").parse::<i32>().unwrap_or(-1));
        let Some(sku) = cell("sku").map(|s| s.to_uppercase()) else {
            problems.push(format!("Line {}: no SKU.", n + 2));
            continue;
        };
        let input = Input { sku: Some(sku.clone()), name: cell("name"), category: cell("category"), supplier: cell("supplier"), description: cell("description"), price_cents: money("price"), cost_cents: money("cost"), on_hand: whole("on_hand"), lead_days: whole("lead_days"), has_size_guide: None };
        let known = products::Entity::find().filter(products::Column::StoreId.eq(ctx.store.id)).filter(products::Column::Sku.eq(&sku)).one(&tx).await?;
        let is_new = known.is_none();
        if is_new && (input.name.is_none() || input.price_cents.is_none()) {
            problems.push(format!("Line {} ({sku}): a new product needs a name and a price.", n + 2));
            continue;
        }
        let mut p = known.map_or_else(|| blank(ctx.store.id), |p| p.into_active_model());
        if let Err(e) = apply(&mut p, input) {
            problems.push(format!("Line {} ({sku}): {}", n + 2, e.message));
            continue;
        }
        if is_new {
            p.insert(&tx).await?;
            added += 1;
        } else {
            p.update(&tx).await?;
            updated += 1;
        }
    }
    if added + updated > 0 {
        log::write(&tx, ctx.store.id, &Actor::from(&ctx), "imported", format!("{added} new products, {updated} updated"), Some("/app/products".into()), None).await?;
    }
    tx.commit().await?;
    Ok(Json(json!({ "added": added, "updated": updated, "problems": problems })))
}

#[derive(Deserialize)]
struct Reorder {
    quantity: i32,
}

async fn reorder(ctx: Ctx, Path(id): Path<Uuid>, Body(b): Body<Reorder>) -> Api<purchase_orders::Model> {
    ctx.need(Role::Approver)?;
    if !(1..=100_000).contains(&b.quantity) { return Err(error::field("quantity", "Enter a quantity from 1 to 100,000.")); }
    let tx = ctx.db.begin().await?;
    let po = stock::order_stock(&tx, ctx.store.id, id, b.quantity, None).await?;
    log::write(&tx, ctx.store.id, &Actor::from(&ctx), "ordered", format!("{} units from {} as PO-{}", po.qty, po.supplier, po.number), Some(format!("/app/products/{id}")), None).await?;
    tx.commit().await?;
    Ok(Json(po))
}

#[derive(FromQueryResult, Serialize)]
struct Purchase {
    id: Uuid,
    number: i32,
    product_id: Uuid,
    product: String,
    art: String,
    tint: String,
    supplier: String,
    qty: i32,
    unit_cost_cents: i64,
    status: String,
    expected_at: DateTimeUtc,
    created_at: DateTimeUtc,
}

async fn purchase_list(ctx: Ctx) -> Api<Vec<Purchase>> {
    Ok(Json(rows(
        &ctx.db,
        "SELECT o.id, o.number, o.product_id, p.name AS product, p.art, p.tint, o.supplier, o.qty, o.unit_cost_cents, o.status, o.expected_at, o.created_at
         FROM purchase_orders o JOIN products p ON p.id = o.product_id WHERE o.store_id = $1 ORDER BY o.number DESC LIMIT 100",
        vec![ctx.store.id.into()],
    ).await?))
}

async fn purchase_act(ctx: Ctx, Path((id, action)): Path<(Uuid, String)>) -> Api<Value> {
    ctx.need(Role::Approver)?;
    let tx = ctx.db.begin().await?;
    let po = match action.as_str() {
        "receive" => stock::receive_stock(&tx, ctx.store.id, id).await?,
        "cancel" => stock::cancel_stock(&tx, ctx.store.id, id).await?,
        _ => return Err(error::missing("action")),
    };
    log::write(&tx, ctx.store.id, &Actor::from(&ctx), &po.status.clone(), format!("PO-{}, {} units from {}", po.number, po.qty, po.supplier), Some(format!("/app/products/{}", po.product_id)), None).await?;
    tx.commit().await?;
    Ok(Json(json!({ "ok": true })))
}
