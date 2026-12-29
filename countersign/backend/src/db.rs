//! Short ways to run hand-written SQL for reports. Values always go in as parameters.
use sea_orm::{ConnectionTrait, DbBackend, DbErr, FromQueryResult, Statement, Value};

fn statement(sql: &str, values: Vec<Value>) -> Statement {
    Statement::from_sql_and_values(DbBackend::Postgres, sql, values)
}

pub async fn rows<T: FromQueryResult>(db: &impl ConnectionTrait, sql: &str, values: Vec<Value>) -> Result<Vec<T>, DbErr> {
    T::find_by_statement(statement(sql, values)).all(db).await
}

pub async fn row<T: FromQueryResult>(db: &impl ConnectionTrait, sql: &str, values: Vec<Value>) -> Result<Option<T>, DbErr> {
    T::find_by_statement(statement(sql, values)).one(db).await
}

#[derive(FromQueryResult)]
struct Number {
    n: Option<i64>,
}

/// One whole number. The query must name it `n`.
pub async fn number(db: &impl ConnectionTrait, sql: &str, values: Vec<Value>) -> Result<i64, DbErr> {
    Ok(row::<Number>(db, sql, values).await?.and_then(|r| r.n).unwrap_or(0))
}
