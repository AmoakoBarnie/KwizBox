//! Phase 6 WebSocket relay parity: drives the Rust `/ws/duel/{code}` route over
//! a real TCP upgrade (tokio-tungstenite) and asserts the frame protocol from
//! `backend/src/routes/duel.py` — joined/peers, progress/finished fan-out with
//! sender exclusion, pong, left/presence on disconnect, pre-accept rejection
//! of malformed codes and full rooms, and cookie-authenticated nicknames.
//!
//! The relay is display-only: it never grades or stores, so the test does not
//! need a real challenge row (the Python oracle also accepts any valid code at
//! the handshake — verified against the oracle probe).
//!
//! Run: cargo test --test duel_relay

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{connect_async, MaybeTlsStream, WebSocketStream};

type WsStream = WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>;

// The parity harness grants duel permission to fixture accounts. Create
// them directly so the 32-player capacity check does not hit login limits.
async fn player(env: &Env, name: &str) -> String {
    sqlx::query("INSERT OR IGNORE INTO users (nickname, class_level, is_guest, is_active) VALUES (?1, 'B9', 0, 1)")
        .bind(name).execute(env.pool()).await.unwrap();
    format!(
        "kwizbox_access={}",
        env.token_for(env.user_id(name).await, false)
    )
}

async fn expect_unauthorized(addr: SocketAddr, cookie: Option<&str>) {
    match connect_with(addr, "AUTHM3", Some("Fallback"), cookie).await {
        Err(tokio_tungstenite::tungstenite::Error::Http(response)) => {
            assert_eq!(response.status(), 401)
        }
        other => panic!("unexpected handshake for invalid identity: {other:?}"),
    }
}

async fn spawn_app(env: &Env) -> SocketAddr {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind test listener");
    let addr = listener.local_addr().expect("listener address");
    let router = env.router();
    tokio::spawn(async move {
        axum::serve(listener, router).await.expect("serve test app");
    });
    addr
}

fn encode_query_component(input: &str) -> String {
    let mut encoded = String::new();
    for byte in input.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(byte as char);
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    encoded
}

async fn connect_with(
    addr: SocketAddr,
    code: &str,
    nickname: Option<&str>,
    cookie: Option<&str>,
) -> Result<WsStream, tokio_tungstenite::tungstenite::Error> {
    let mut url = format!("ws://{addr}/ws/duel/{code}");
    if let Some(nickname) = nickname {
        url.push_str("?nickname=");
        url.push_str(&encode_query_component(nickname));
    }
    let mut request = url
        .as_str()
        .into_client_request()
        .expect("build websocket request");
    if let Some(cookie) = cookie {
        request
            .headers_mut()
            .insert("cookie", cookie.parse().expect("cookie header"));
    }
    connect_async(request)
        .await
        .map(|(socket, _response)| socket)
}

async fn connect(
    addr: SocketAddr,
    code: &str,
    nickname: Option<&str>,
    cookie: Option<&str>,
) -> WsStream {
    connect_with(addr, code, nickname, cookie)
        .await
        .expect("websocket upgrade")
}

async fn next_json(socket: &mut WsStream) -> Value {
    loop {
        match socket.next().await.expect("websocket closed") {
            Ok(Message::Text(text)) => return serde_json::from_str(&text).expect("frame is JSON"),
            Ok(Message::Close(_)) => panic!("socket closed before the expected frame"),
            Ok(Message::Ping(_) | Message::Pong(_) | Message::Binary(_) | Message::Frame(_)) => {
                continue
            }
            Err(error) => panic!("websocket error while reading: {error}"),
        }
    }
}

async fn next_json_within(socket: &mut WsStream, timeout: Duration) -> Value {
    match tokio::time::timeout(timeout, next_json(socket)).await {
        Ok(value) => value,
        Err(_) => panic!("timed out waiting for the next websocket frame"),
    }
}

async fn send_json(socket: &mut WsStream, value: &Value) {
    socket
        .send(Message::text(value.to_string()))
        .await
        .expect("send websocket frame");
}

#[tokio::test]
async fn live_duel_relay_matches_python_frame_protocol() {
    let env = Env::new().await;
    let addr = spawn_app(&env).await;

    // Alice joins alone: private snapshot with no peers.
    let mut alice = connect(
        addr,
        "TEST123",
        Some("Alice"),
        Some(&player(&env, "Alice").await),
    )
    .await;
    let joined = next_json(&mut alice).await;
    assert_eq!(joined["type"], "joined");
    assert_eq!(joined["code"], "TEST123");
    assert_eq!(joined["you"], "Alice");
    assert_eq!(joined["players"], json!(["Alice"]));
    assert_eq!(joined["peers"], json!([]));

    // Bob joins: his snapshot includes Alice with no progress, and Alice sees
    // the presence broadcast (not Bob's private snapshot).
    let mut bob = connect(
        addr,
        "TEST123",
        Some("Bob"),
        Some(&player(&env, "Bob").await),
    )
    .await;
    let joined = next_json(&mut bob).await;
    assert_eq!(joined["you"], "Bob");
    assert_eq!(joined["players"], json!(["Alice", "Bob"]));
    assert_eq!(joined["peers"].as_array().expect("peers").len(), 1);
    assert_eq!(joined["peers"][0]["nickname"], "Alice");
    assert!(joined["peers"][0]["progress"].is_null());

    let presence = next_json(&mut alice).await;
    assert_eq!(presence["type"], "presence");
    assert_eq!(presence["code"], "TEST123");
    assert_eq!(presence["players"], json!(["Alice", "Bob"]));
    assert_eq!(presence["count"], 2);

    // Progress is broadcast to everyone except the sender, with the cleaned
    // five-field progress object.
    send_json(
        &mut alice,
        &json!({"type": "progress", "index": 3, "total": 12, "correct": 2, "score": 40, "finished": false}),
    )
    .await;
    let progress = next_json(&mut bob).await;
    assert_eq!(progress["type"], "progress");
    assert_eq!(progress["nickname"], "Alice");
    assert_eq!(progress["index"], 3);
    assert_eq!(progress["total"], 12);
    assert_eq!(progress["correct"], 2);
    assert_eq!(progress["score"], 40);
    assert_eq!(progress["finished"], false);
    assert!(
        !progress
            .as_object()
            .expect("progress object")
            .contains_key("code"),
        "progress frames must not carry the room code"
    );

    // No echo to the sender.
    let echoed = tokio::time::timeout(Duration::from_millis(400), alice.next()).await;
    assert!(
        echoed.is_err(),
        "Alice received her own progress frame: {echoed:?}"
    );

    // ping/pong is a private reply to the sender, not a broadcast.
    send_json(&mut bob, &json!({"type": "ping"})).await;
    let pong = next_json(&mut bob).await;
    assert_eq!(pong, json!({"type": "pong"}));

    // finished broadcasts score/correct/total and marks the socket's record.
    send_json(
        &mut bob,
        &json!({"type": "finished", "index": 12, "total": 12, "correct": 12, "score": 150, "finished": true}),
    )
    .await;
    let finished = next_json(&mut alice).await;
    assert_eq!(finished["type"], "finished");
    assert_eq!(finished["nickname"], "Bob");
    assert_eq!(finished["score"], 150);
    assert_eq!(finished["correct"], 12);
    assert_eq!(finished["total"], 12);
    assert!(
        !finished
            .as_object()
            .expect("finished object")
            .contains_key("index"),
        "finished frames carry the summary only"
    );

    // A late progress packet from the finisher cannot un-finish their board.
    send_json(
        &mut bob,
        &json!({"type": "progress", "index": 1, "total": 12, "correct": 0, "score": 0, "finished": false}),
    )
    .await;
    let progress = next_json(&mut alice).await;
    assert_eq!(progress["nickname"], "Bob");
    assert_eq!(progress["finished"], true, "finished must be terminal");

    // Out-of-range values are clamped like the oracle's _clean_progress.
    send_json(
        &mut alice,
        &json!({"type": "progress", "index": -50, "total": 9999, "correct": 9999, "score": -7, "finished": false}),
    )
    .await;
    let progress = next_json(&mut bob).await;
    assert_eq!(progress["index"], 0);
    assert_eq!(progress["total"], 100);
    assert_eq!(progress["correct"], 100);
    assert_eq!(progress["score"], 0);

    // Disconnect: left only when the nickname has no other socket, then
    // presence. Send the close frame and drop the stream rather than waiting
    // for the server's close reply (the relay tears the socket down after
    // cleanup); bound the reads so a server bug fails instead of hanging.
    alice.send(Message::Close(None)).await.ok();
    drop(alice);
    let left = next_json_within(&mut bob, Duration::from_secs(3)).await;
    assert_eq!(left["type"], "left");
    assert_eq!(left["nickname"], "Alice");
    let presence = next_json_within(&mut bob, Duration::from_secs(3)).await;
    assert_eq!(presence["type"], "presence");
    assert_eq!(presence["players"], json!(["Bob"]));
    assert_eq!(presence["count"], 1);

    // Unknown message types are ignored, not errors: the socket still
    // answers a ping that follows them.
    send_json(&mut bob, &json!({"type": "chat", "text": "hello"})).await;
    send_json(&mut bob, &json!({"not": "a type"})).await;
    send_json(&mut bob, &json!({"type": "ping"})).await;
    let pong = next_json_within(&mut bob, Duration::from_secs(3)).await;
    assert_eq!(
        pong["type"], "pong",
        "ignored messages must not block the socket"
    );
}

#[tokio::test]
async fn live_duel_rejects_invalid_code_and_full_room_pre_accept() {
    let env = Env::new().await;
    let addr = spawn_app(&env).await;

    // The oracle closes before accept with 1008 for malformed codes; the HTTP
    // upgrade a browser/proxy sees is 403 (verified against the Python probe).
    let error = connect_with(addr, "AB", Some("X"), Some(&player(&env, "X").await)).await;
    match error {
        Err(tokio_tungstenite::tungstenite::Error::Http(response)) => {
            assert_eq!(
                response.status(),
                403,
                "invalid code must be rejected pre-accept"
            );
        }
        other => panic!("expected HTTP 403 for invalid code, got {other:?}"),
    }

    // A room is capped at 32 sockets (the oracle's MAX_PLAYERS_PER_ROOM); the
    // 33rd is rejected pre-accept with the same 403 the oracle produces when it
    // closes before accepting (its internal close code is 1013).
    let mut holders: Vec<WsStream> = Vec::new();
    for index in 0..32 {
        let nickname = format!("P{index}");
        let mut socket = connect(
            addr,
            "FULL123",
            Some(&nickname),
            Some(&player(&env, &nickname).await),
        )
        .await;
        let joined = next_json(&mut socket).await;
        assert_eq!(joined["type"], "joined");
        assert_eq!(joined["you"], nickname);
        holders.push(socket);
    }
    let full = connect_with(
        addr,
        "FULL123",
        Some("P32"),
        Some(&player(&env, "P32").await),
    )
    .await;
    match full {
        Err(tokio_tungstenite::tungstenite::Error::Http(response)) => {
            assert_eq!(
                response.status(),
                403,
                "full room must be rejected pre-accept"
            );
        }
        other => panic!("expected HTTP 403 for a full room, got {other:?}"),
    }
    drop(holders);
}

#[tokio::test]
async fn live_duel_uses_cookie_nickname_over_query() {
    let env = Env::new().await;
    sqlx::query(
        "INSERT INTO users (id, nickname, class_level, is_guest, is_active) \
         VALUES (1, 'Alpha', 'B9', 0, 1)",
    )
    .execute(env.pool())
    .await
    .expect("seed user 1");
    let token = env.token_for(1, false);
    let addr = spawn_app(&env).await;

    // The signed-in account wins over the spoofable query parameter.
    let mut socket = connect(
        addr,
        "TEST999",
        Some("Imposter"),
        Some(&format!("kwizbox_access={token}")),
    )
    .await;
    let joined = next_json(&mut socket).await;
    assert_eq!(joined["you"], "Alpha");
    assert_eq!(joined["players"], json!(["Alpha"]));
    assert_eq!(joined["peers"], json!([]));

    expect_unauthorized(addr, None).await;
}

#[tokio::test]
async fn handshake_requires_a_current_active_user_cookie_for_account_identity() {
    let env = Env::new().await;
    let token = env.guest("Native learner").await;
    let user_id = env.user_id("Native learner").await;
    let cookie = format!("kwizbox_access={token}");
    let addr = spawn_app(&env).await;

    let mut valid = connect(addr, "AUTHM3", Some("Fallback"), Some(&cookie)).await;
    assert_eq!(next_json(&mut valid).await["you"], "Native learner");
    drop(valid);

    let (status, _, _) = env
        .call_cookie("POST", "/auth/logout", Some(&cookie), None, None)
        .await;
    assert_eq!(status, 200);
    expect_unauthorized(addr, Some(&cookie)).await;

    let fresh = env.token_for(user_id, true);
    sqlx::query("UPDATE users SET is_active = 0 WHERE id = ?1")
        .bind(user_id)
        .execute(env.pool())
        .await
        .expect("disable fixture user");
    expect_unauthorized(addr, Some(&format!("kwizbox_access={fresh}"))).await;

    sqlx::query("UPDATE users SET is_active = 1 WHERE id = ?1")
        .bind(user_id)
        .execute(env.pool())
        .await
        .expect("enable fixture user");
    kwizbox_backend::auth::bump_token_version(env.pool(), user_id, false)
        .await
        .expect("change account epoch");
    expect_unauthorized(addr, Some(&format!("kwizbox_access={fresh}"))).await;

    // An admin credential whose numeric subject happens to match a user
    // must never impersonate that user's nickname.
    let admin = kwizbox_backend::auth::create_admin_token("parity-secret", user_id, 3600).unwrap();
    expect_unauthorized(addr, Some(&format!("kwizbox_access={admin}"))).await;
}

#[tokio::test]
async fn actual_websocket_upgrade_rejects_unlisted_origins() {
    let env = Env::new().await;
    let addr = spawn_app(&env).await;
    let cookie = player(&env, "Guest").await;
    for origin in [
        "https://evil.example",
        "null",
        "http://localhost:5173.evil.example",
    ] {
        let url = format!("ws://{addr}/ws/duel/ORIGM3?nickname=Guest");
        let mut request = url.as_str().into_client_request().unwrap();
        request
            .headers_mut()
            .insert("cookie", cookie.parse().unwrap());
        request
            .headers_mut()
            .insert("origin", origin.parse().unwrap());
        match connect_async(request).await {
            Err(tokio_tungstenite::tungstenite::Error::Http(response)) => {
                assert_eq!(response.status(), 403)
            }
            other => panic!("unlisted Origin must fail the actual upgrade: {other:?}"),
        }
    }
    let url = format!("ws://{addr}/ws/duel/ORIGM3?nickname=Guest");
    let mut request = url.as_str().into_client_request().unwrap();
    request
        .headers_mut()
        .insert("cookie", cookie.parse().unwrap());
    request
        .headers_mut()
        .insert("origin", "http://localhost:5173".parse().unwrap());
    let (mut socket, _) = connect_async(request)
        .await
        .expect("configured origin upgrade");
    assert_eq!(next_json(&mut socket).await["you"], "Guest");
    // The existing no-Origin native handshake is exercised by all other tests.
}

#[tokio::test]
async fn live_duel_reconnect_keeps_best_progress() {
    let env = Env::new().await;
    let addr = spawn_app(&env).await;

    let mut first = connect(
        addr,
        "RECON1",
        Some("Alice"),
        Some(&player(&env, "Alice").await),
    )
    .await;
    let _ = next_json(&mut first).await;
    send_json(
        &mut first,
        &json!({"type": "progress", "index": 8, "total": 12, "correct": 5, "score": 90, "finished": false}),
    )
    .await;

    let mut second = connect(
        addr,
        "RECON1",
        Some("Alice"),
        Some(&player(&env, "Alice").await),
    )
    .await;
    let joined = next_json(&mut second).await;
    assert_eq!(joined["you"], "Alice");
    assert_eq!(
        joined["players"],
        json!(["Alice"]),
        "duplicate nickname collapses"
    );

    // The second socket reports a lower progress; Bob must still see the best
    // snapshot for the nickname (peers keep the highest rank).
    let mut bob = connect(
        addr,
        "RECON1",
        Some("Bob"),
        Some(&player(&env, "Bob").await),
    )
    .await;
    let joined = next_json(&mut bob).await;
    assert_eq!(joined["peers"][0]["nickname"], "Alice");
    assert_eq!(joined["peers"][0]["progress"]["index"], 8);
    assert_eq!(joined["peers"][0]["progress"]["score"], 90);

    // Alice's newer, lower progress replaces the record for her own socket but
    // the peer board still shows the best of the two sockets.
    send_json(
        &mut second,
        &json!({"type": "progress", "index": 2, "total": 12, "correct": 1, "score": 10, "finished": false}),
    )
    .await;
    let progress = next_json(&mut bob).await;
    assert_eq!(progress["nickname"], "Alice");
    assert_eq!(
        progress["index"], 2,
        "the latest socket progress is authoritative for that socket"
    );

    // Closing one of Alice's sockets while the other stays connected must not
    // announce "left" (the nickname is still present) but refreshes presence.
    first.send(Message::Close(None)).await.ok();
    drop(first);
    let presence = next_json(&mut bob).await;
    assert_eq!(presence["type"], "presence");
    assert_eq!(presence["players"], json!(["Alice", "Bob"]));
    assert_eq!(presence["count"], 2);
    assert_eq!(
        presence["players"],
        json!(["Alice", "Bob"]),
        "the nickname stays online with one socket"
    );

    // When the last Alice socket goes, the departure is announced.
    second.send(Message::Close(None)).await.ok();
    drop(second);
    let left = next_json(&mut bob).await;
    assert_eq!(left["type"], "left");
    assert_eq!(left["nickname"], "Alice");
    let presence = next_json(&mut bob).await;
    assert_eq!(presence["players"], json!(["Bob"]));
    assert_eq!(presence["count"], 1);
}
