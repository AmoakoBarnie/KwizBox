//! Private, ephemeral duel chat. The public progress relay carries only an
//! invalidation hint. Every message read and write rechecks the user session
//! and the two seats in the actual challenge.
use std::{
    collections::{HashMap, VecDeque},
    hash::{BuildHasher, RandomState},
    sync::{Arc, LazyLock, Mutex},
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
    text: String,
    sent_at: i64,
}

#[derive(Default)]
struct Chat {
    messages: VecDeque<Message>,
    seat: Option<String>,
    closes: i64,
}

// Include the challenge's internal ID and creator to isolate reused codes.
type Rooms = Arc<Mutex<HashMap<(i64, i64), Chat>>>;

#[derive(Deserialize)]
#[serde(untagged, deny_unknown_fields)]
enum Post {
    Reply { text: String },
    Control { action: Control, seat: String },
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Control {
    Block,
    Report,
}

const REPLIES: [&str; 9] = [
    "Ready?",
    "I’m ready!",
    "Good luck!",
    "Nice one!",
    "Keep going!",
    "So close!",
    "Good game!",
    "Well played!",
    "Rematch?",
];

fn clean(input: &str) -> Result<String, &'static str> {
    REPLIES
        .iter()
        .find(|&&reply| reply == input)
        .map(|reply| (*reply).to_owned())
        .ok_or("Choose a quick reply.")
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
    let Some((id, host, expires, status, rival, joined, created, last_finish)) = sqlx::query_as::<
        _,
        (i64, i64, Option<String>, String, Option<i64>, Option<String>, Option<String>, Option<String>),
    >(
        "SELECT c.id, c.creator_id, c.expires_at, c.status, first.player_id, first.started_at, c.created_at,
           (SELECT MAX(s.completed_at) FROM challenge_sessions s WHERE s.challenge_code=c.code)
         FROM challenges c LEFT JOIN challenge_sessions first ON first.id=(
           SELECT s.id FROM challenge_sessions s WHERE s.challenge_code=c.code
           AND s.player_id <> c.creator_id ORDER BY s.id LIMIT 1)
         WHERE c.code=?1",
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
    // Derive the other seat here. The client never supplies a player ID.
    let opponent = if user.id == host { rival } else { Some(host) };
    // A confirmation can outlive both the opponent and in-memory messages.
    // This opaque comparison tag never grants access or selects the target.
    static SEATS: LazyLock<RandomState> = LazyLock::new(RandomState::new);
    let seat = rival.map(|r| {
        format!(
            "{:016x}",
            SEATS.hash_one((&code, key, &created, r, &joined))
        )
    });
    if let Some(Post::Control { action, seat: seen }) = post {
        let Some(other) = opponent else {
            return Ok(reject(
                StatusCode::BAD_REQUEST,
                "Wait for a player to join.",
            ));
        };
        if seat.as_ref() != Some(&seen)
            || rooms
                .lock()
                .expect("chat lock")
                .get(&key)
                .is_some_and(|room| room.seat.is_some() && room.seat != seat)
        {
            return Err(AppError::GoneDetail("This duel chat has closed.".into()));
        }
        let reported = matches!(action, Control::Report);
        // Recheck the seats in the write itself in case a deletion intervened.
        let changed = sqlx::query(
            "INSERT INTO duel_chat_blocks(blocker_id, blocked_id, reported_at)
             SELECT ?1, ?2, ?3 FROM challenges c
             JOIN challenge_sessions first ON first.id=(
                 SELECT id FROM challenge_sessions WHERE challenge_code=c.code
                 AND player_id<>c.creator_id ORDER BY id LIMIT 1)
             WHERE c.id=?4 AND c.code=?5 AND c.creator_id=?6 AND first.player_id=?7
             AND first.started_at IS ?8 AND c.created_at IS ?9
             ON CONFLICT(blocker_id, blocked_id) DO UPDATE SET
             reported_at=COALESCE(duel_chat_blocks.reported_at, excluded.reported_at)",
        )
        .bind(user.id)
        .bind(other)
        .bind(reported.then_some(now))
        .bind(id)
        .bind(&code)
        .bind(host)
        .bind(rival)
        .bind(&joined)
        .bind(&created)
        .execute(&state.pool)
        .await?;
        if changed.rows_affected() == 0 {
            return Err(AppError::GoneDetail("This duel chat has closed.".into()));
        }
        rooms.lock().expect("chat lock").remove(&key);
        super::duel::broadcast_to(&code, &json!({"type":"chat_changed"}), None).await;
        return Ok((
            [(header::CACHE_CONTROL, "private, no-store")],
            Json(json!({"blocked": true, "reported": reported})),
        )
            .into_response());
    }
    if let Some(other) = opponent {
        let blocked: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM duel_chat_blocks WHERE
            (blocker_id=?1 AND blocked_id=?2) OR (blocker_id=?2 AND blocked_id=?1))",
        )
        .bind(user.id)
        .bind(other)
        .fetch_one(&state.pool)
        .await?;
        if blocked {
            return Err(AppError::GoneDetail("This duel chat is closed.".into()));
        }
    }
    let mut changed = false;
    let messages: Vec<Value> = {
        let mut all = rooms.lock().expect("chat lock");
        // A deleted or replaced guest session must not hand its chat to
        // a later entrant. Never reassign an occupied seat.
        if let Some(room) = all.get_mut(&key) {
            if room.seat.is_some() && room.seat != seat {
                return Err(AppError::GoneDetail("This duel chat has closed.".into()));
            }
            room.seat.clone_from(&seat);
        }
        if let Some(Post::Reply { text }) = post {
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
            chat.seat.clone_from(&seat);
            let next = chat.messages.back().map_or(1, |m| m.id + 1);
            if chat.messages.len() >= HISTORY {
                chat.messages.pop_front();
            }
            chat.messages.push_back(Message {
                id: next,
                sender: user.id,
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
                            "id": m.id, "mine": m.sender == user.id,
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
            "messages":messages, "seconds_left":closes-now, "waiting":rival.is_none(), "seat":seat
        })),
    )
        .into_response())
}

async fn read(
    State(state): State<AppState>,
    Extension(rooms): Extension<Rooms>,
    auth: AuthUser,
    Path(code): Path<String>,
) -> Result<Response, AppError> {
    exchange(state, rooms, auth, code, None).await
}

async fn send(
    State(state): State<AppState>,
    Extension(rooms): Extension<Rooms>,
    auth: AuthUser,
    Path(code): Path<String>,
    payload: Result<Json<Post>, axum::extract::rejection::JsonRejection>,
) -> Result<Response, AppError> {
    let Json(post) = match payload {
        Ok(post) => post,
        Err(e) => return Ok(reject(e.status(), "Choose a quick reply or chat control.")),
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
    fn preset_replies_only() {
        for text in REPLIES {
            assert_eq!(clean(text).unwrap(), text);
        }
        for text in [
            "",
            "Hello",
            "Ready? ",
            "Ready?\nHi",
            "054-123-4567",
            "user@example.org",
        ] {
            assert!(clean(text).is_err());
        }
    }
}
