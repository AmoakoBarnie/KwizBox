//! Live duel relay — a thin, display-only WebSocket room per challenge code.
//!
//! Port of `backend/src/routes/duel.py` (ADR 0002). The challenge code is the
//! room key; this socket only relays *display* signals (progress, score-so-far,
//! finished). It never grades, never stores scores and never marks a challenge
//! completed — `/quiz/challenge/{code}/submit` stays the single source of truth.
//!
//! Rooms live in memory per process (deliberate for the single-process deploy;
//! a multi-worker setup would need a shared broker). Identity comes from the
//! HttpOnly `kwizbox_access` cookie when it is valid so the nickname cannot be
//! spoofed; guests/cookie-less callers fall back to the sanitised `nickname`
//! query parameter.
//!
//! Pre-accept rejections (invalid code, full room) are answered with HTTP 403,
//! which is what Starlette's `websocket.close()` before `accept()` produces for
//! a real client — verified against the Python oracle (TestClient synthesises
//! close code 1008, browsers/proxies see 403).

use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

use axum::{
    extract::{
        ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade},
        Path, Query, State,
    },
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::auth::optional_user;
use crate::state::AppState;

const MAX_PLAYERS_PER_ROOM: usize = 32;
const MAX_MESSAGE_BYTES: usize = 4096;
const NICKNAME_MAX: usize = 24;
const CODE_MIN_LEN: usize = 4;
const CODE_MAX_LEN: usize = 8;

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
struct Progress {
    index: i64,
    total: i64,
    correct: i64,
    score: i64,
    finished: bool,
}

impl Progress {
    /// `_clean_progress`: clamp numeric fields and coerce `finished`.
    fn clean(data: &Value) -> Self {
        let clamped = |key: &str, low: i64, high: i64| -> i64 {
            data.get(key)
                .and_then(Value::as_i64)
                .map(|value| low.max(high.min(value)))
                .unwrap_or(0)
        };

        let finished = match data.get("finished") {
            Some(Value::Bool(value)) => *value,
            Some(Value::Number(value)) => value.as_i64().map(|value| value != 0).unwrap_or(false),
            _ => false,
        };

        Self {
            index: clamped("index", 0, 100),
            total: clamped("total", 0, 100),
            correct: clamped("correct", 0, 100),
            score: clamped("score", 0, 100_000),
            finished,
        }
    }

    fn value(&self) -> Value {
        json!({
            "index": self.index,
            "total": self.total,
            "correct": self.correct,
            "score": self.score,
            "finished": self.finished,
        })
    }

    /// `_progress_rank`: finishing is terminal, then index/score/correct/total.
    fn rank(&self) -> (u8, i64, i64, i64, i64) {
        (
            self.finished as u8,
            self.index,
            self.score,
            self.correct,
            self.total,
        )
    }
}

struct Player {
    nickname: String,
    progress: Option<Progress>,
    tx: tokio::sync::mpsc::UnboundedSender<Message>,
}

struct Room {
    /// Connection order preserved so `players`/peer order matches Python.
    players: Vec<(u64, Player)>,
}

type Rooms = HashMap<String, Room>;

fn rooms() -> &'static Mutex<Rooms> {
    static ROOMS: OnceLock<Mutex<Rooms>> = OnceLock::new();
    ROOMS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn next_player_id() -> u64 {
    static COUNTER: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
}

fn unique_players(room: &Room) -> Vec<String> {
    let mut players: Vec<String> = Vec::new();
    for (_, player) in &room.players {
        if !players.iter().any(|existing| existing == &player.nickname) {
            players.push(player.nickname.clone());
        }
    }
    players
}

/// `_peers`: unique peers with the best progress seen for each nickname, in
/// first-connection order.
fn peers(room: &Room, exclude_id: Option<u64>, exclude_nickname: Option<&str>) -> Vec<Value> {
    let mut nicknames: Vec<String> = Vec::new();
    let mut best: Vec<Option<Progress>> = Vec::new();

    for (id, player) in &room.players {
        if Some(*id) == exclude_id || player.nickname == exclude_nickname.unwrap_or_default() {
            continue;
        }
        if let Some(index) = nicknames.iter().position(|name| name == &player.nickname) {
            let replace = match (&player.progress, &best[index]) {
                (Some(next), Some(current)) => next.rank() > current.rank(),
                (Some(_), None) => true,
                (None, Some(_)) | (None, None) => false,
            };
            if replace {
                best[index] = player.progress.clone();
            }
        } else {
            nicknames.push(player.nickname.clone());
            best.push(player.progress.clone());
        }
    }

    nicknames
        .into_iter()
        .zip(best)
        .map(|(nickname, progress)| {
            json!({
                "nickname": nickname,
                "progress": progress.map(|progress| progress.value()).unwrap_or(Value::Null),
            })
        })
        .collect()
}

fn latest_progress(room: &Room, nickname: &str) -> Option<Progress> {
    room.players
        .iter()
        .filter(|(_, player)| player.nickname == nickname)
        .filter_map(|(_, player)| player.progress.clone())
        .max_by_key(|progress| progress.rank())
}

// ---------------------------------------------------------------------------
// Nickname resolution / sanitising
// ---------------------------------------------------------------------------

fn sanitize_nickname(raw: Option<&str>) -> String {
    let filtered: String = raw
        .unwrap_or_default()
        .chars()
        .filter(|c| {
            c.is_alphanumeric()
                || *c == '_'
                || *c == '.'
                || *c == '-'
                || *c == '\''
                || c.is_whitespace()
        })
        .collect();

    // Collapse whitespace runs, then trim and truncate like the Python regex.
    let mut collapsed = String::with_capacity(filtered.len());
    let mut previous_whitespace = false;
    for c in filtered.chars() {
        if c.is_whitespace() {
            if !previous_whitespace {
                collapsed.push(' ');
            }
            previous_whitespace = true;
        } else {
            collapsed.push(c);
            previous_whitespace = false;
        }
    }
    let collapsed = collapsed.trim();
    let truncated: String = collapsed.chars().take(NICKNAME_MAX).collect();
    let truncated = truncated.trim();
    if truncated.is_empty() {
        "Player".to_string()
    } else {
        truncated.to_string()
    }
}

async fn resolve_nickname(state: &AppState, headers: &HeaderMap, fallback: Option<&str>) -> String {
    // Share HTTP's signature, expiry, active-account, epoch and revocation
    // checks. Keep the existing cookie-only handshake contract: a query
    // nickname is merely a guest display label, never an authenticated ID.
    let mut cookie_headers = HeaderMap::new();
    if let Some(cookie) = headers.get(header::COOKIE) {
        cookie_headers.insert(header::COOKIE, cookie.clone());
    }
    if let Some(user) = optional_user(&state.pool, &state.config.jwt_secret, &cookie_headers).await
    {
        if !user.nickname.is_empty() {
            return sanitize_nickname(Some(&user.nickname));
        }
    }
    sanitize_nickname(fallback)
}

// ---------------------------------------------------------------------------
// Fan-out
// ---------------------------------------------------------------------------

pub(super) async fn broadcast_to(code: &str, payload: &Value, exclude_id: Option<u64>) {
    let clients: Vec<tokio::sync::mpsc::UnboundedSender<Message>> = {
        let rooms = rooms().lock().expect("rooms mutex");
        let Some(room) = rooms.get(code) else {
            return;
        };
        room.players
            .iter()
            .filter(|(id, _)| Some(*id) != exclude_id)
            .map(|(_, player)| player.tx.clone())
            .collect()
    };

    let text = match serde_json::to_string(payload) {
        Ok(text) => text,
        Err(error) => {
            tracing::debug!(%error, "failed to serialize duel payload");
            return;
        }
    };
    for tx in clients {
        // A dead socket is cleaned up by its own handler; never let one failed
        // send break the broadcast for everyone else.
        let _ = tx.send(Message::text(text.clone()));
    }
}

async fn broadcast_presence(code: &str, exclude_id: Option<u64>) {
    let (players, count) = {
        let rooms = rooms().lock().expect("rooms mutex");
        match rooms.get(code) {
            Some(room) => (unique_players(room), room.players.len()),
            None => return,
        }
    };
    broadcast_to(
        code,
        &json!({
            "type": "presence",
            "code": code,
            "players": players,
            "count": count,
        }),
        exclude_id,
    )
    .await;
}

async fn cleanup(code: &str, player_id: u64, nickname: &str) {
    let nickname_still_present = {
        let mut rooms = rooms().lock().expect("rooms mutex");
        let Some(room) = rooms.get_mut(code) else {
            return;
        };
        room.players.retain(|(id, _)| *id != player_id);
        let still_present = room
            .players
            .iter()
            .any(|(_, player)| player.nickname == nickname);
        if room.players.is_empty() {
            rooms.remove(code);
            return;
        }
        still_present
    };

    // Only announce a departure when the nickname has no other live socket: a
    // reconnect can briefly overlap the old connection and the rival should not
    // see "left" (and lose the progress board) then.
    if !nickname_still_present {
        broadcast_to(code, &json!({"type": "left", "nickname": nickname}), None).await;
    }
    broadcast_presence(code, None).await;
}

// ---------------------------------------------------------------------------
// Socket
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct DuelQuery {
    nickname: Option<String>,
}

fn is_valid_code(code: &str) -> bool {
    let len = code.len();
    (CODE_MIN_LEN..=CODE_MAX_LEN).contains(&len)
        && code
            .bytes()
            .all(|byte| byte.is_ascii_uppercase() || byte.is_ascii_digit())
}

async fn run_room(socket: WebSocket, code: String, nickname: String) {
    let (mut sink, mut stream) = socket.split();
    let (out_tx, mut out_rx) = tokio::sync::mpsc::unbounded_channel::<Message>();

    let writer = tokio::spawn(async move {
        while let Some(message) = out_rx.recv().await {
            if sink.send(message).await.is_err() {
                break;
            }
        }
    });

    let player_id = next_player_id();

    // Inherit the best progress any socket for this nickname already reported.
    let inherited = {
        let rooms = rooms().lock().expect("rooms mutex");
        rooms
            .get(&code)
            .and_then(|room| latest_progress(room, &nickname))
    };

    let registered = {
        let mut rooms = rooms().lock().expect("rooms mutex");
        // The oracle's `_rooms` is a defaultdict: joining an unseen code creates
        // the room (the relay is display-only and never validates the challenge).
        let room = rooms.entry(code.clone()).or_insert_with(|| Room {
            players: Vec::new(),
        });
        if room.players.len() < MAX_PLAYERS_PER_ROOM {
            room.players.push((
                player_id,
                Player {
                    nickname: nickname.clone(),
                    progress: inherited,
                    tx: out_tx.clone(),
                },
            ));
            true
        } else {
            false
        }
    };

    if !registered {
        let _ = out_tx.send(Message::Close(Some(CloseFrame {
            code: 1013,
            reason: "Duel room is full".into(),
        })));
        drop(out_tx);
        let _ = writer.await;
        return;
    }

    let (players, peers) = {
        let rooms = rooms().lock().expect("rooms mutex");
        let room = rooms.get(&code).expect("room exists");
        (
            unique_players(room),
            peers(room, Some(player_id), Some(&nickname)),
        )
    };

    let joined = json!({
        "type": "joined",
        "code": code,
        "you": nickname,
        "players": players,
        "peers": peers,
    });
    let joined_text = serde_json::to_string(&joined).expect("serialize joined message");
    if out_tx.send(Message::text(joined_text)).is_err() {
        cleanup(&code, player_id, &nickname).await;
        return;
    }

    broadcast_presence(&code, Some(player_id)).await;

    while let Some(message) = stream.next().await {
        let Ok(message) = message else {
            break;
        };
        let Message::Text(text) = message else {
            // Binary frames are outside the protocol (Starlette's receive_text
            // would error and tear the connection down).
            break;
        };
        let raw: &str = &text;
        if raw.len() > MAX_MESSAGE_BYTES {
            continue;
        }
        let Ok(data) = serde_json::from_str::<Value>(raw) else {
            continue;
        };
        let Some(object) = data.as_object() else {
            continue;
        };
        match object.get("type").and_then(Value::as_str) {
            Some("ping") => {
                let _ = out_tx.send(Message::text(r#"{"type":"pong"}"#.to_string()));
            }
            Some("progress") => {
                let progress = Progress::clean(&data);
                let previous = {
                    let rooms = rooms().lock().expect("rooms mutex");
                    rooms
                        .get(&code)
                        .and_then(|room| room.players.iter().find(|(id, _)| *id == player_id))
                        .and_then(|(_, player)| player.progress.clone())
                };
                // A late, out-of-order packet must never un-finish a player.
                let progress = Progress {
                    finished: progress.finished
                        || previous.is_some_and(|previous| previous.finished),
                    ..progress
                };
                if let Some(rooms) = rooms().lock().expect("rooms mutex").get_mut(&code) {
                    if let Some(player) = room_player_mut(rooms, player_id) {
                        player.progress = Some(progress.clone());
                    }
                }
                broadcast_to(
                    &code,
                    &json!({
                        "type": "progress",
                        "nickname": nickname,
                        "index": progress.index,
                        "total": progress.total,
                        "correct": progress.correct,
                        "score": progress.score,
                        "finished": progress.finished,
                    }),
                    Some(player_id),
                )
                .await;
            }
            Some("finished") => {
                let finished_payload = serde_json::json!({
                    "finished": true,
                });
                let data = if let Some(object) = data.as_object() {
                    let mut merged = object.clone();
                    merged.insert("finished".to_string(), Value::Bool(true));
                    Value::Object(merged)
                } else {
                    finished_payload
                };
                let progress = Progress::clean(&data);
                if let Some(rooms) = rooms().lock().expect("rooms mutex").get_mut(&code) {
                    if let Some(player) = room_player_mut(rooms, player_id) {
                        player.progress = Some(progress.clone());
                    }
                }
                broadcast_to(
                    &code,
                    &json!({
                        "type": "finished",
                        "nickname": nickname,
                        "score": progress.score,
                        "correct": progress.correct,
                        "total": progress.total,
                    }),
                    Some(player_id),
                )
                .await;
            }
            // Unknown message types are ignored — this is not a chat server.
            _ => {}
        }
    }

    drop(out_tx);
    cleanup(&code, player_id, &nickname).await;
    let _ = writer.await;
}

fn room_player_mut(room: &mut Room, player_id: u64) -> Option<&mut Player> {
    room.players
        .iter_mut()
        .find(|(id, _)| *id == player_id)
        .map(|(_, player)| player)
}

async fn duel_room(
    State(state): State<AppState>,
    _family: crate::routes::family::DuelGate,
    headers: HeaderMap,
    Query(query): Query<DuelQuery>,
    ws: WebSocketUpgrade,
    Path(code): Path<String>,
) -> Response {
    // Browser WebSocket upgrades do not perform a CORS preflight. Check the
    // actual handshake Origin; native clients can omit it but receive no
    // additional identity or scoring authority by doing so.
    if let Some(origin) = headers.get(header::ORIGIN) {
        if !state.config.allowed_origins.contains(origin) {
            return StatusCode::FORBIDDEN.into_response();
        }
    }
    let room_code = code.trim().to_uppercase();
    if !is_valid_code(&room_code) {
        // Pre-accept close: real clients see HTTP 403 (see module docs).
        return StatusCode::FORBIDDEN.into_response();
    }

    let full = {
        let rooms = rooms().lock().expect("rooms mutex");
        rooms
            .get(&room_code)
            .map(|room| room.players.len() >= MAX_PLAYERS_PER_ROOM)
            .unwrap_or(false)
    };
    if full {
        return StatusCode::FORBIDDEN.into_response();
    }

    let nickname = resolve_nickname(&state, &headers, query.nickname.as_deref()).await;

    ws.on_upgrade(move |socket| async move {
        run_room(socket, room_code, nickname).await;
    })
}

pub fn router() -> Router<AppState> {
    Router::new().route("/ws/duel/{code}", get(duel_room))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nickname_sanitising_matches_python() {
        assert_eq!(sanitize_nickname(Some("<script> Ada")), "script Ada");
        assert_eq!(sanitize_nickname(Some("  Alice   Smith ")), "Alice Smith");
        assert_eq!(sanitize_nickname(Some("O'Brien")), "O'Brien");
        assert_eq!(sanitize_nickname(Some("a/b\\c")), "abc");
        assert_eq!(sanitize_nickname(Some("")), "Player");
        assert_eq!(sanitize_nickname(None), "Player");
        let long = "x".repeat(40);
        assert_eq!(sanitize_nickname(Some(&long)).len(), NICKNAME_MAX);
    }

    #[test]
    fn code_validation() {
        assert!(is_valid_code("ABC123"));
        assert!(is_valid_code("ABC1"));
        assert!(is_valid_code("ABCDEFGH"));
        assert!(!is_valid_code("ABC"));
        assert!(!is_valid_code("ABCDEFGHI"));
        assert!(!is_valid_code("ABC-123"));
        assert!(!is_valid_code("AB C12"));
    }

    #[test]
    fn progress_clamping() {
        let dirty = serde_json::json!({
            "index": -50, "total": 9999, "correct": 9999, "score": -7, "finished": false
        });
        assert_eq!(
            Progress::clean(&dirty).value(),
            json!({"index": 0, "total": 100, "correct": 100, "score": 0, "finished": false})
        );
        let finished = Progress::clean(&serde_json::json!({"finished": true}));
        assert!(finished.finished);
        assert_eq!(finished.index, 0);
    }

    #[test]
    fn progress_rank_prefers_finished_then_index_then_score() {
        let base = Progress {
            index: 5,
            total: 12,
            correct: 2,
            score: 30,
            finished: false,
        };
        let finished = Progress {
            finished: true,
            index: 1,
            total: 12,
            correct: 0,
            score: 0,
        };
        assert!(finished.rank() > base.rank());
        let higher_index = Progress {
            index: 9,
            score: 0,
            ..base.clone()
        };
        assert!(higher_index.rank() > base.rank());
        let higher_score = Progress {
            score: 31,
            index: 5,
            ..base.clone()
        };
        assert!(higher_score.rank() > base.rank());
    }

    #[test]
    fn peers_dedupe_nicknames_and_keep_best_progress() {
        let mut room = Room {
            players: Vec::new(),
        };
        room.players.push((
            1,
            Player {
                nickname: "Alpha".to_string(),
                progress: Some(Progress {
                    index: 2,
                    ..Progress::clean(&serde_json::json!({}))
                }),
                tx: tokio::sync::mpsc::unbounded_channel().0,
            },
        ));
        room.players.push((
            2,
            Player {
                nickname: "Alpha".to_string(),
                progress: Some(Progress {
                    index: 7,
                    ..Progress::clean(&serde_json::json!({}))
                }),
                tx: tokio::sync::mpsc::unbounded_channel().0,
            },
        ));
        room.players.push((
            3,
            Player {
                nickname: "Beta".to_string(),
                progress: None,
                tx: tokio::sync::mpsc::unbounded_channel().0,
            },
        ));

        let values = peers(&room, None, None);
        assert_eq!(values.len(), 2);
        assert_eq!(values[0]["nickname"], "Alpha");
        assert_eq!(values[0]["progress"]["index"], 7);
        assert_eq!(values[1]["nickname"], "Beta");
        assert!(values[1]["progress"].is_null());

        let own = peers(&room, Some(2), Some("Alpha"));
        assert_eq!(own.len(), 1);
        assert_eq!(own[0]["nickname"], "Beta");
    }
}
