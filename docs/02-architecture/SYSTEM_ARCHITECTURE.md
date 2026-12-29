# System architecture

The browser and Capacitor app share one React client. During development Vite proxies selected routes to Rust on port 8001. The [Fly configuration](../../fly-rust.toml) runs the paired Rust and web build on port 8080.

```mermaid
flowchart TD
  Web[Browser] --> UI[React client]
  Android[Capacitor] --> UI
  UI -->|JSON and cookies| API[Axum routes]
  UI <-->|Presence and progress| WS[Duel WebSocket]
  UI -->|Saved practice| Local[Device storage]
  API -->|SQLx| DB[(SQLite on /data)]
  Catalogue[Embedded reviewed catalogue] --> Views[Connection-local views]
  DB --> Views
  Views --> API
  API --> Rooms[Temporary chat rooms]
```

## Request flow

1. [The web client](../../frontend/src/api.js) sends a learner cookie or an explicit admin token. [Axum](../../backend-rust/src/app.rs) routes requests and serves the static build.
2. [Question selection](../../backend-rust/src/routes/quiz.rs) applies class, subject and other filters to the [eligible bank](DATABASE_SCHEMA.md#reviewed-content). Free Play can adapt to a learner. Daily uses a shared UTC schedule.
3. Online packs freeze their grading data in [quiz_attempts](DATABASE_SCHEMA.md#quiz_attempts). The server checks answers and completes the attempt atomically. An identical retry returns the stored result.
4. Live Duel uses its own [challenge endpoints](API_DOCUMENTATION.md#friend-challenge-submission). The server verifies the reviewed pack version and grades the submission. The socket displays progress. [Chat](API_DOCUMENTATION.md#duel-chat) uses separate HTTP requests.
5. Offline Practice downloads answer keys and grades locally. The device never uploads those results for credit.

## Operational boundaries

The [Rust image](../../backend-rust/Dockerfile) serves the frontend and uses persistent SQLite at `/data/trivia.db`. A single machine owns the mounted volume. Chat messages, room connections and rate limits are process-local. Account blocks and report timestamps persist in SQLite. A restart loses that temporary state. Scaling out would require coordinating it as well as changing the storage design.

The Python reference remains useful for differential tests. For rollback, preserve the compatible frontend, worker, backend and database contracts described in the [runbook](../06-deployment/RUST_CUTOVER_RUNBOOK.md).

## Game audio

The React shell owns one gesture-activated Web Audio graph across routes. Outcomes are announced by their existing owners. A separate optional cache holds only the public MP3. The static Rust fallback serves it as `audio/mpeg`. Neither scoring nor startup awaits audio. See [ADR 022](../07-project-history/decisions/ADR-022-game-audio.md).

## Offline shell

[ADR-010](../07-project-history/decisions/ADR-010-secure-offline-cold-start.md) describes the offline startup design. The [Vite plugin](../../frontend/build/offlineShellPlugin.js) and [worker](../../frontend/src/service-worker.js) implement these boundaries.

| Boundary | Behavior |
|---|---|
| Build | Local Vite plugin reads final written index/JS/CSS/favicon/manifest bytes; emits a versioned worker and SHA-256 fetch-integrity entries. No Workbox/PWA package is reintroduced. |
| Shell installation | Same-origin public resources only; credentials omitted; missing, redirected, opaque, error or integrity-mismatched resources fail the new installation. Partial shell writes are cleaned up. |
| Offline navigation | Known public SPA routes use the current version's index; query and fragment remain in the browser URL. Exact listed assets use that version's cache. `/admin`, unknown paths and API descendants do not receive an offline HTML fallback. |
| Account/API access | Shared API requests use `cache: 'no-store'` and bypass the worker. Offline startup exposes no cached identity; reconnection validates the HttpOnly cookie. |
| Practice | IndexedDB/localStorage pack and explicit `kwizbox-offline-media` remain separate; no official attempts, score uploads, background sync or leaderboard writes are introduced. |
| Updates | No forced reload, `skipWaiting` or `clients.claim`; a new worker waits for all old controlled tabs to close. Readiness requires complete cache contents. |
| Eviction repair | On startup/reconnect, an explicit worker message may refetch only missing pinned public entries, with a 30-second fetch abort budget. Concurrent checks coalesce; surviving entries remain on failure and readiness is rechecked. No general runtime cache or background queue. |
| Cleanup | Only old `kwizbox-shell-v1-*` caches and the exact old Workbox precache for this scope are removed. Saved packs/media and unrelated caches survive. |
| Server | Rust serves actual emitted index/worker/manifest bytes with security and no-store/revalidation headers; no script injection or timestamp rewriting. Static fallback supports GET/HEAD only and keeps API/containment guards. |
| Native/development | Capacitor uses its bundled shell; native and Vite development skip web worker registration. The retained Python static path is not the supported PWA-serving path. |

The first online installation and a saved practice pack are prerequisites for
offline reopening. Browser storage eviction remains possible. Optional 3D
models and external typography are not shell downloads, so the existing 2D and
system-font fallbacks remain necessary.
