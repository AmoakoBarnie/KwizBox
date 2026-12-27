use std::net::SocketAddr;

use axum::http::HeaderValue;
use thiserror::Error;

const DEFAULT_ORIGINS: &[&str] = &[
    "https://kwizbox.infinityfree.io",
    "https://www.kwizbox.infinityfree.io",
    "https://localhost",
    "http://localhost",
    "http://localhost:5173",
    "http://localhost:5174",
    "capacitor://localhost",
];

#[derive(Clone, Debug)]
pub struct Config {
    pub bind_addr: SocketAddr,
    pub database_url: String,
    pub jwt_secret: String,
    pub allowed_origins: Vec<HeaderValue>,
    pub request_timeout_secs: u64,
    pub max_body_bytes: usize,
    pub enforce_foreign_keys: bool,
    /// Stage gate for the learner rewards upgrade. Rewards are disabled by
    /// default and must remain inert until their stage is explicitly enabled.
    pub rewards_enabled: bool,
    /// Stage 6 rollout allowlist: user ids that get rewards while the
    /// global flag stays off (test accounts first, then gradual).
    pub rewards_test_user_ids: std::collections::HashSet<i64>,
    pub access_token_ttl_secs: i64,
    pub admin_token_ttl_secs: i64,
    pub frontend_dist: String,
    pub static_questions: String,
}

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("JWT_SECRET must be set and non-empty")]
    MissingJwtSecret,
    #[error("PORT must be a valid TCP port, got {0:?}")]
    InvalidPort(String),
    #[error("ALLOWED_ORIGINS contains an invalid header value: {0:?}")]
    InvalidOrigin(String),
}

fn env_flag_value(value: Option<&str>) -> bool {
    matches!(value.unwrap_or("false"), "1" | "true" | "yes" | "on")
}

fn env_flag(name: &str) -> bool {
    env_flag_value(std::env::var(name).ok().as_deref())
}

/// Parse a comma-separated user-id list (rollout allowlist). Invalid or
/// non-positive entries are ignored so a typo can never widen the rollout.
fn parse_user_id_list(value: Option<&str>) -> std::collections::HashSet<i64> {
    value
        .unwrap_or_default()
        .split(',')
        .filter_map(|part| part.trim().parse::<i64>().ok())
        .filter(|id| *id > 0)
        .collect()
}

impl Config {
    pub fn from_env() -> Result<Self, ConfigError> {
        let jwt_secret = std::env::var("JWT_SECRET").map_err(|_| ConfigError::MissingJwtSecret)?;
        if jwt_secret.trim().is_empty() {
            return Err(ConfigError::MissingJwtSecret);
        }

        let port = std::env::var("PORT").unwrap_or_else(|_| "8001".to_string());
        let port: u16 = port
            .parse()
            .map_err(|_| ConfigError::InvalidPort(port.clone()))?;

        let database_url =
            std::env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite:///./trivia.db".to_string());

        let origins = std::env::var("ALLOWED_ORIGINS")
            .ok()
            .filter(|value| !value.trim().is_empty())
            .map(|value| {
                value
                    .split(',')
                    .map(|origin| origin.trim().to_string())
                    .filter(|origin| !origin.is_empty())
                    .collect::<Vec<_>>()
            })
            .unwrap_or_else(|| {
                DEFAULT_ORIGINS
                    .iter()
                    .map(|origin| (*origin).to_string())
                    .collect()
            });

        let mut allowed_origins = Vec::with_capacity(origins.len());
        for origin in origins {
            let parsed = HeaderValue::from_str(&origin)
                .map_err(|_| ConfigError::InvalidOrigin(origin.clone()))?;
            allowed_origins.push(parsed);
        }

        let request_timeout_secs = std::env::var("REQUEST_TIMEOUT_SECS")
            .ok()
            .and_then(|value| value.parse().ok())
            .unwrap_or(15);
        let max_body_bytes = std::env::var("MAX_BODY_BYTES")
            .ok()
            .and_then(|value| value.parse().ok())
            .unwrap_or(2 * 1024 * 1024);
        let enforce_foreign_keys = env_flag("ENABLE_FOREIGN_KEYS");
        let rewards_enabled = env_flag("KWIZBOX_REWARDS_ENABLED");
        let rewards_test_user_ids = parse_user_id_list(
            std::env::var("KWIZBOX_REWARDS_TEST_USER_IDS")
                .ok()
                .as_deref(),
        );
        let access_token_ttl_secs = std::env::var("ACCESS_TOKEN_EXPIRE_MINUTES")
            .ok()
            .and_then(|value| value.parse::<i64>().ok())
            // This setting is in minutes; conversion to seconds happens once.
            .unwrap_or(60 * 24 * 30)
            * 60;
        let admin_token_ttl_secs = std::env::var("ADMIN_TOKEN_EXPIRE_MINUTES")
            .ok()
            .and_then(|value| value.parse::<i64>().ok())
            .unwrap_or(120)
            * 60;
        let frontend_dist =
            std::env::var("FRONTEND_DIST").unwrap_or_else(|_| "./frontend/dist".to_string());
        let static_questions = std::env::var("STATIC_QUESTIONS_DIR")
            .unwrap_or_else(|_| "./static/questions".to_string());

        Ok(Self {
            bind_addr: SocketAddr::from(([0, 0, 0, 0], port)),
            database_url,
            jwt_secret,
            allowed_origins,
            request_timeout_secs,
            max_body_bytes,
            enforce_foreign_keys,
            rewards_enabled,
            rewards_test_user_ids,
            access_token_ttl_secs,
            admin_token_ttl_secs,
            frontend_dist,
            static_questions,
        })
    }

    /// Whether rewards are active for one learner: globally enabled, or
    /// the learner is on the test-account rollout allowlist.
    pub fn rewards_enabled_for(&self, user_id: i64) -> bool {
        self.rewards_enabled || self.rewards_test_user_ids.contains(&user_id)
    }

    /// Whether rewards are active for anyone. Admin surfaces aggregate
    /// every learner, so they key off the global switch or a non-empty
    /// rollout allowlist.
    pub fn any_rewards_enabled(&self) -> bool {
        self.rewards_enabled || !self.rewards_test_user_ids.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::{env_flag_value, parse_user_id_list};

    #[test]
    fn env_flags_default_off_and_accept_existing_truthy_spellings() {
        assert!(!env_flag_value(None));
        assert!(!env_flag_value(Some("")));
        assert!(!env_flag_value(Some("false")));
        assert!(!env_flag_value(Some("0")));
        assert!(env_flag_value(Some("1")));
        assert!(env_flag_value(Some("true")));
        assert!(env_flag_value(Some("yes")));
        assert!(env_flag_value(Some("on")));
    }

    #[test]
    fn user_id_lists_ignore_invalid_entries() {
        assert!(parse_user_id_list(None).is_empty());
        assert!(parse_user_id_list(Some("")).is_empty());
        assert!(parse_user_id_list(Some(" , ,")).is_empty());
        let ids = parse_user_id_list(Some("3, 17 ,42"));
        assert_eq!(ids.len(), 3);
        assert!(ids.contains(&3) && ids.contains(&17) && ids.contains(&42));
        let cleaned = parse_user_id_list(Some("5,nope,-2,0,7x,5"));
        assert_eq!(cleaned.len(), 1);
        assert!(cleaned.contains(&5));
    }
}
