//! KwizBox Rust backend (Phase 1 scaffold).
//!
//! Phase 1 owns process lifecycle, configuration, the SQLite connection pool,
//! structured logging, request hardening and health/readiness probes. The
//! business routes are deliberately absent here: the Python backend remains
//! live until a feature has passed parity testing behind this scaffold.

pub mod achievements;
pub mod app;
pub mod auth;
pub mod config;
pub mod database;
pub mod error;
pub mod maintenance;
pub mod missions;
pub mod progress;
pub mod rate_limit;
pub mod rewards;
pub mod shop;
pub mod routes;
pub mod schema;
pub mod scoring;
pub mod security;
pub mod state;
pub mod static_files;
pub mod timeutil;
pub mod xp;
