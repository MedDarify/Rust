//! Creating and moving orders. Used by the order pages and by the agents.
use crate::core::risk;
use crate::db;
use crate::entities::{channels, customers, order_items, orders, products, stores};
use crate::error::{self, Result};
use chrono::Utc;
use sea_orm::sea_query::Expr;
use sea_orm::*;
use serde::Deserialize;
use uuid::Uuid;

pub fn number(prefix: &str, n: i32) -> String {
    format!("#{prefix}-{n}")
}

pub async fn find(db: &impl ConnectionTrait, store: Uuid, id: Uuid) -> Result<orders::Model> {
    orders::Entity::find_by_id(id)
        .filter(orders::Column::StoreId.eq(store))
        .lock_exclusive()
        .one(db)
        .await?
        .ok_or_else(|| error::missing("order"))
}

#[derive(Deserialize)]
pub struct NewLine {
    pub product_id: Uuid,
    pub qty: i32,
}

#[derive(Deserialize)]
pub struct NewOrder {
    pub channel_id: Uuid,
    pub customer_name: String,
    pub customer_email: String,
    pub ship_city: String,
    #[serde(default)]
    pub express: bool,
    pub items: Vec<NewLine>,
}

/// Adds or takes away units. Never lets the shelf go below zero.
pub async fn move_stock(db: &impl ConnectionTrait, product: Uuid, by: i32) -> Result<bool, DbErr> {
    let done = products::Entity::update_many()
        .col_expr(products::Column::OnHand, Expr::col(products::Column::OnHand).add(by))
        .filter(products::Column::Id.eq(product))
        .filter(products::Column::OnHand.gte(-by))
        .exec(db)
        .await?;
    Ok(done.rows_affected == 1)
}

pub async fn create(tx: &DatabaseTransaction, store_id: Uuid, new: NewOrder) -> Result<orders::Model> {
    let email = new.customer_email.trim().to_lowercase();
    let city = new.ship_city.trim().to_string();
    if new.customer_name.trim().is_empty() {
        return Err(error::field("customer_name", "Enter the customer's name."));
    }
    if !email.contains('@') {
        return Err(error::field("customer_email", "Enter an email like name@example.com."));
    }
    if city.is_empty() {
        return Err(error::field("ship_city", "Enter the city to ship to."));
    }
    if new.items.is_empty() {
        return Err(error::field("items", "Add at least one product."));
    }
    channels::Entity::find_by_id(new.channel_id)
        .filter(channels::Column::StoreId.eq(store_id))
        .one(tx)
        .await?
        .ok_or_else(|| error::field("channel_id", "Pick a channel."))?;

    let mut lines = Vec::new();
    let mut total = 0;
    for l in &new.items {
        let p = products::Entity::find_by_id(l.product_id).filter(products::Column::StoreId.eq(store_id)).one(tx).await?.ok_or_else(|| error::missing("product"))?;
        if !(1..=10_000).contains(&l.qty) {
            return Err(error::field("items", format!("Enter how many {} to send.", p.name)));
        }
        if !move_stock(tx, p.id, -l.qty).await? {
            return Err(error::field("items", format!("Only {} of {} left.", p.on_hand, p.name)));
        }
        total += p.price_cents * l.qty as i64;
        lines.push((p.id, l.qty, p.price_cents));
    }

    let now = Utc::now();
    let known = customers::Entity::find().filter(customers::Column::StoreId.eq(store_id)).filter(customers::Column::Email.eq(&email)).one(tx).await?;
    let customer = match known {
        Some(c) => c,
        None => {
            customers::ActiveModel {
                id: Set(Uuid::new_v4()),
                store_id: Set(store_id),
                name: Set(new.customer_name.trim().into()),
                email: Set(email),
                city: Set(city.clone()),
                note: Set(String::new()),
                marketing_ok: Set(false),
                created_at: Set(now),
            }
            .insert(tx)
            .await?
        }
    };
    let id = customer.id;
    let (risk, why) = risk::score(&risk::Facts {
        total_cents: total,
        usual_cents: db::number(tx, "SELECT avg(total_cents)::bigint AS n FROM orders WHERE store_id = $1", vec![store_id.into()]).await?,
        past_orders: db::number(tx, "SELECT count(*) AS n FROM orders WHERE customer_id = $1", vec![id.into()]).await?,
        past_refunds: db::number(tx, "SELECT count(*) AS n FROM orders WHERE customer_id = $1 AND refunded_cents > 0", vec![id.into()]).await?,
        express: new.express,
        ship_city: &city,
        home_city: &customer.city,
    });

    // Locks the store row, so two orders can't take the same number.
    let store = stores::Entity::find_by_id(store_id).lock_exclusive().one(tx).await?.ok_or_else(|| error::missing("store"))?;
    let n = store.next_order;
    let mut store = store.into_active_model();
    store.next_order = Set(n + 1);
    store.update(tx).await?;

    let order = orders::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(store_id),
        number: Set(n),
        customer_id: Set(id),
        channel_id: Set(new.channel_id),
        status: Set("paid".into()),
        total_cents: Set(total),
        refunded_cents: Set(0),
        risk: Set(risk),
        risk_notes: Set(why.into()),
        express: Set(new.express),
        ship_city: Set(city),
        tracking: Set(None),
        placed_at: Set(now),
        shipped_at: Set(None),
    }
    .insert(tx)
    .await?;
    order_items::Entity::insert_many(lines.into_iter().map(|(product_id, qty, unit_cents)| order_items::ActiveModel {
        id: Set(Uuid::new_v4()),
        store_id: Set(store_id),
        order_id: Set(order.id),
        product_id: Set(product_id),
        qty: Set(qty),
        unit_cents: Set(unit_cents),
    }))
    .exec(tx)
    .await?;
    Ok(order)
}

/// Puts an order's units back on the shelf.
pub async fn restock(db: &impl ConnectionTrait, order: Uuid) -> Result<(), DbErr> {
    for i in order_items::Entity::find().filter(order_items::Column::OrderId.eq(order)).all(db).await? {
        move_stock(db, i.product_id, i.qty).await?;
    }
    Ok(())
}

/// Gives back part or all of what is left of an order's payment.
pub async fn refund(db: &impl ConnectionTrait, order: orders::Model, cents: i64) -> Result<orders::Model> {
    let left = order.total_cents - order.refunded_cents;
    if cents <= 0 || cents > left {
        return Err(error::field("amount", format!("Enter an amount up to {}.", crate::core::money::usd(left))));
    }
    let mut o = order.into_active_model();
    o.refunded_cents = Set(o.refunded_cents.unwrap() + cents);
    if cents == left {
        o.status = Set("refunded".into());
    }
    Ok(o.update(db).await?)
}
