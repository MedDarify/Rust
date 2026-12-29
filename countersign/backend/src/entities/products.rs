//! Something the store sells.
use sea_orm::entity::prelude::*;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Serialize)]
#[sea_orm(table_name = "products")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub store_id: Uuid,
    #[sea_orm(column_type = "Text")]
    pub sku: String,
    #[sea_orm(column_type = "Text")]
    pub name: String,
    #[sea_orm(column_type = "Text")]
    pub category: String,
    #[sea_orm(column_type = "Text")]
    pub art: String,
    #[sea_orm(column_type = "Text")]
    pub tint: String,
    pub price_cents: i64,
    pub cost_cents: i64,
    pub on_hand: i32,
    pub inbound: i32,
    pub lead_days: i32,
    #[sea_orm(column_type = "Text")]
    pub supplier: String,
    #[sea_orm(column_type = "Text")]
    pub rival_name: Option<String>,
    pub rival_price_cents: Option<i64>,
    pub has_size_guide: bool,
    #[sea_orm(column_type = "Text")]
    pub description: String,
    pub created_at: DateTimeUtc,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
