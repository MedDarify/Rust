//! Stock ordered from a supplier.
use sea_orm::entity::prelude::*;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Serialize)]
#[sea_orm(table_name = "purchase_orders")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub store_id: Uuid,
    pub number: i32,
    pub product_id: Uuid,
    #[sea_orm(column_type = "Text")]
    pub supplier: String,
    pub qty: i32,
    pub unit_cost_cents: i64,
    #[sea_orm(column_type = "Text")]
    pub status: String,
    pub decision_id: Option<Uuid>,
    pub expected_at: DateTimeUtc,
    pub created_at: DateTimeUtc,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
