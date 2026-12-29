//! One purchase.
use sea_orm::entity::prelude::*;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Serialize)]
#[sea_orm(table_name = "orders")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub store_id: Uuid,
    pub number: i32,
    pub customer_id: Uuid,
    pub channel_id: Uuid,
    #[sea_orm(column_type = "Text")]
    pub status: String,
    pub total_cents: i64,
    pub refunded_cents: i64,
    pub risk: i32,
    #[sea_orm(column_type = "JsonBinary")]
    pub risk_notes: Json,
    pub express: bool,
    #[sea_orm(column_type = "Text")]
    pub ship_city: String,
    #[sea_orm(column_type = "Text")]
    pub tracking: Option<String>,
    pub placed_at: DateTimeUtc,
    pub shipped_at: Option<DateTimeUtc>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
