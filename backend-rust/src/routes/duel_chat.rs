//! Private, ephemeral duel chat. The public progress relay carries only an
//! invalidation hint. Every message read and write rechecks the user session
//! and the two seats in the actual challenge.
use std::{
    collections::{HashMap, VecDeque},
    sync::{Arc, Mutex},
    time::Duration,
};

use axum::{
    extract::{DefaultBodyLimit, Path, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Extension, Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    auth::AuthUser,
    error::AppError,
    state::AppState,
    timeutil::{now_unix, parse_sqlite_timestamp},
};

const HISTORY: usize = 30;
const MAX_ROOMS: usize = 256;
const MESSAGE_TTL: i64 = 30 * 60;
const AFTER_GAME: i64 = 5 * 60;

struct Message {
    id: u64,
    sender: i64,
    name: String,
    text: String,
    sent_at: i64,
}

#[derive(Default)]
struct Chat {
    messages: VecDeque<Message>,
    rival: Option<i64>,
    closes: i64,
}

// Include the challenge's internal ID and creator to isolate reused codes.
type Rooms = Arc<Mutex<HashMap<(i64, i64), Chat>>>;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Post {
    text: String,
}

fn clean(input: &str) -> Result<String, &'static str> {
    let text = input.trim();
    if text.is_empty() || text.chars().count() > 160 {
        return Err("Write a message of 1–160 characters.");
    }
    if text.chars().any(|c| {
        c.is_control()
            || matches!(c,
        '\u{200b}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{feff}')
    }) {
        return Err("Use one line of plain text.");
    }
    // Discourage common contact details. This is not a general content filter.
    let lower = text.to_lowercase();
    if lower.contains(['@', '＠'])
        || lower.contains("://")
        || lower.contains("www.")
        || lower.chars().filter(|c| c.is_numeric()).count() >= 7
        || lower.split_whitespace().any(|word| {
            word.split(['.', '。'])
                .skip(1)
                .any(|part| part.chars().take_while(|c| c.is_alphabetic()).count() >= 2)
        })
    {
        return Err("Keep phone numbers, links and contact details out of chat.");
    }
    Ok(text.to_owned())
}

fn reject(status: StatusCode, detail: &str) -> Response {
    (status, Json(json!({"detail": detail}))).into_response()
}

fn prune(chat: &mut Chat, now: i64) {
    while chat
        .messages
        .front()
        .is_some_and(|m| m.sent_at + MESSAGE_TTL <= now)
    {
        chat.messages.pop_front();
    }
}

async fn exchange(
    state: AppState,
    rooms: Rooms,
    auth: AuthUser,
    code: String,
    post: Option<Post>,
) -> Result<Response, AppError> {
    let code = code.to_ascii_uppercase();
    let user = auth.user;
    let Some((id, host, expires, status, rival, last_finish)) = sqlx::query_as::<
        _,
        (
            i64,
            i64,
            Option<String>,
            String,
            Option<i64>,
            Option<String>,
        ),
    >(
        "SELECT c.id, c.creator_id, c.expires_at, c.status,
           (SELECT s.player_id FROM challenge_sessions s WHERE s.challenge_code=c.code
            AND s.player_id <> c.creator_id ORDER BY s.id LIMIT 1),
           (SELECT MAX(s.completed_at) FROM challenge_sessions s WHERE s.challenge_code=c.code)
         FROM challenges c WHERE c.code=?1",
    )
    .bind(&code)
    .fetch_optional(&state.pool)
    .await?
    else {
        return Err(AppError::NotFound);
    };
    if user.id != host && Some(user.id) != rival {
        return Ok(reject(
            StatusCode::FORBIDDEN,
            "Chat is for the host and the first player to join.",
        ));
    }
    let now = now_unix();
    let timestamp = |s: Option<String>| {
        s.and_then(|s| parse_sqlite_timestamp(&s))
            .map_or(0, |v| v.0)
    };
    let mut closes = timestamp(expires);
    if status == "completed" {
        closes = closes.min(timestamp(last_finish) + AFTER_GAME);
    } else if status != "open" {
        closes = 0;
    }
    let key = (id, host);
    if closes <= now {
        rooms.lock().expect("chat lock").remove(&key);
        return Err(AppError::GoneDetail("This duel chat has closed.".into()));
    }
    let mut changed = false;
    let messages: Vec<Value> = {
        let mut all = rooms.lock().expect("chat lock");
        // A deleted or replaced guest session must not hand its chat to
        // a later entrant. Never reassign an occupied seat.
        if let Some(room) = all.get_mut(&key) {
            if room.rival.is_some() && room.rival != rival {
                return Err(AppError::GoneDetail("This duel chat has closed.".into()));
            }
            room.rival = rival;
        }
        if let Some(Post { text }) = post {
            let text = match clean(&text) {
                Ok(text) => text,
                Err(reason) => return Ok(reject(StatusCode::BAD_REQUEST, reason)),
            };
            if !state
                .rate_limiter
                .check(&format!("chat:user:{}", user.id), 15)
            {
                return Ok(reject(
                    StatusCode::TOO_MANY_REQUESTS,
                    "Chat is moving fast. Please wait a minute.",
                ));
            }
            if all.len() >= MAX_ROOMS && !all.contains_key(&key) {
                return Err(AppError::Unavailable);
            }
            let chat = all.entry(key).or_insert_with(|| {
                let weak = Arc::downgrade(&rooms);
                // One bounded cleanup task per active room, even if nobody returns.
                tokio::spawn(async move {
                    loop {
                        tokio::time::sleep(Duration::from_secs(60)).await;
                        let Some(store) = weak.upgrade() else { break };
                        let mut guard = store.lock().expect("chat lock");
                        let Some(room) = guard.get_mut(&key) else {
                            break;
                        };
                        let now = now_unix();
                        prune(room, now);
                        if room.messages.is_empty() || room.closes <= now {
                            guard.remove(&key);
                            break;
                        }
                    }
                });
                Chat::default()
            });
            chat.rival = rival;
            let next = chat.messages.back().map_or(1, |m| m.id + 1);
            if chat.messages.len() >= HISTORY {
                chat.messages.pop_front();
            }
            chat.messages.push_back(Message {
                id: next,
                sender: user.id,
                name: user.nickname,
                text,
                sent_at: now,
            });
            changed = true;
        }
        all.get_mut(&key)
            .map(|room| {
                room.closes = closes;
                prune(room, now);
                room.messages
                    .iter()
                    .map(|m| {
                        json!({
                            "id": m.id, "name": m.name, "mine": m.sender == user.id,
                            "text": m.text, "sent_at": m.sent_at,
                        })
                    })
                    .collect()
            })
            .unwrap_or_default()
    };
    if changed {
        super::duel::broadcast_to(&code, &json!({"type":"chat_changed"}), None).await;
    }
    Ok((
        [(header::CACHE_CONTROL, "private, no-store")],
        Json(json!({
            "messages":messages, "seconds_left":closes-now, "waiting":rival.is_none()
        })),
    )
        .into_response())
}

async fn read(
    State(state): State<AppState>,
    Extension(rooms): Extension<Rooms>,
    _family: super::family::DuelGate,
    auth: AuthUser,
    Path(code): Path<String>,
) -> Result<Response, AppError> {
    exchange(state, rooms, auth, code, None).await
}

async fn send(
    State(state): State<AppState>,
    Extension(rooms): Extension<Rooms>,
    _family: super::family::DuelGate,
    auth: AuthUser,
    Path(code): Path<String>,
    payload: Result<Json<Post>, axum::extract::rejection::JsonRejection>,
) -> Result<Response, AppError> {
    let Json(post) = match payload {
        Ok(post) => post,
        Err(e) => return Ok(reject(e.status(), "Send one plain text message.")),
    };
    exchange(state, rooms, auth, code, Some(post)).await
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/challenge/{code}/chat", get(read).post(send))
        .layer(DefaultBodyLimit::max(2048))
        .layer(Extension(Rooms::default()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn plain_messages_only() {
        assert_eq!(clean("  Ready? 👋  ").unwrap(), "Ready? 👋");
        assert!(clean(&"🚀".repeat(160)).is_ok());
        for s in [
            "",
            " x\ny ",
            "054-123-4567",
            "user@example.org",
            "hello\u{202e}!",
            "https://abc",
            "abc.com/path",
            &"🚀".repeat(161),
        ] {
            assert!(clean(s).is_err());
        }
    }
}
