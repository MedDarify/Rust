//! Rules shared by every feature: who is signed in, what they may do, how
//! errors look, and how actions are recorded. Services build on top of this.

pub mod access;
pub mod audit;
pub mod auth;
pub mod demo;
pub mod error;
pub mod extract;
pub mod password;
pub mod rate_limit;
pub mod validate;
