//! KwizBox Rust backend (Phase 1 scaffold).
//!
//! Phase 1 owns process lifecycle, configuration, the SQLite connection pool,
//! structured logging, request hardening and health/readiness probes. The
//! business routes are deliberately absent here: the Python backend remains
//! live until a feature has passed parity testing behind this scaffold.

pub mod app;
pub mod config;
pub mod database;
pub mod error;
pub mod routes;
pub mod state;
