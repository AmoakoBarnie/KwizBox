use std::sync::Arc;

use kwizbox_backend::{
    app, config::Config, database, error::AppError, rate_limit::RateLimiter, schema,
    state::AppState,
};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();

    let filter = tracing_subscriber::EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info,tower_http=debug"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let config = Arc::new(Config::from_env()?);
    let pool = database::connect(&config.database_url, config.enforce_foreign_keys).await?;

    let schema_status = schema::ensure_schema(&pool).await?;
    let violations = schema::fk_violation_count(&pool).await?;
    match schema_status {
        schema::SchemaStatus::Fresh => tracing::info!("database schema created from migrations"),
        schema::SchemaStatus::Existing => tracing::info!("existing database schema verified"),
    }
    if violations > 0 {
        if config.enforce_foreign_keys {
            tracing::error!(
                violations,
                "refusing to start: FK enforcement enabled but legacy violations remain"
            );
            return Err(AppError::Schema(format!(
                "{violations} foreign-key violations; run 'kwizbox-db-maintenance clean --apply --backup <path>' after a backup"
            ))
            .into());
        }
        tracing::warn!(
            violations,
            "legacy foreign-key violations present; foreign-key enforcement is off"
        );
    }

    let state = AppState {
        config: config.clone(),
        pool,
        rate_limiter: RateLimiter::new(),
    };

    let router = app::build(state);
    let listener = tokio::net::TcpListener::bind(config.bind_addr).await?;
    tracing::info!(addr = %listener.local_addr()?, "KwizBox Rust backend listening");

    axum::serve(
        listener,
        router.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await?;

    tracing::info!("KwizBox Rust backend stopped");
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to listen for Ctrl+C");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
}
