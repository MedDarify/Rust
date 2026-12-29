use chrono::NaiveDate;
use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Serialize)]
#[sea_orm(table_name = "visits")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    pub day: NaiveDate,
    pub slot: i16,
    pub name: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}

#[derive(Deserialize)]
pub struct Booking {
    pub day: NaiveDate,
    pub slot: i16,
    pub name: String,
}

impl Booking {
    pub fn is_fine(&self) -> bool {
        let letters = self.name.trim().chars().count();
        (0..=15).contains(&self.slot) && (1..=80).contains(&letters)
    }
}
