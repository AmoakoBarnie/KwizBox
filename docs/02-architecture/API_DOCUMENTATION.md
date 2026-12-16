# API documentation

Part of `docs/02-architecture/`. Endpoint inventory, checked by scanning the route
<<<<<<< HEAD
decorators on 2026-11-13: 55 decorators, one of them a WebSocket. For interactive
=======
decorators on 2026-11-13: 55 route decorators, including 1 WebSocket. For interactive
>>>>>>> docs/human-voice-b
docs, start the backend and open `/docs`; FastAPI generates the OpenAPI schema.

## Base URL

- Local development: `http://localhost:8001`. The frontend dev server proxies to it
  from `http://localhost:5174`.
- Production: <https://kwizbox-gh.fly.dev>. The web build is same-origin, so the
  frontend and the API share one origin. Android and Capacitor builds set
  `VITE_API_URL=https://kwizbox-gh.fly.dev` explicitly.

## Conventions

- JSON in, JSON out, with Pydantic validation on the schemas.
- Login puts a JWT in the HttpOnly `kwizbox_access` cookie. `Authorization: Bearer <JWT>`
  still works for scripts and tests. Admin routes need a separate admin token from
  `POST /admin/token`.
- Errors use standard HTTP status codes and FastAPI error bodies.
- Security invariant: a quiz pack never contains `answer_index` or `explanation`
  (REQ-QUIZ-002). The one exception is `POST /quiz/offline-pack`, which returns the
  answer key so a saved pack can be graded on the device. Offline results are
  practice only: they write no `QuizSession`, XP, seen history or leaderboard
  entries. Daily challenge packs are refused by that endpoint. See
  `docs/adr/0003-offline-practice-answer-keys.md`.

## App-level routes (`main.py`)

| Method & path | Purpose | Auth |
|---|---|---|
| `GET /` | Serve the built frontend (SPA entry) | None |
| `GET /health` | Health check → `{"status":"ok","service":"kwizbox"}` | None |
| `GET /manifest.webmanifest`, `GET /sw.js`, `GET /workbox-{version}.js` | PWA assets | None |
| `GET /media/questions/{file}` | Question diagram SVGs | None |
| `GET /{full_path:path}` | SPA fallback routing | None |

## Auth (`routes/auth.py`: prefix `/auth`)

| Method & path | Purpose | Auth |
|---|---|---|
| `POST /auth/register` | Create account (nickname, password, class, school code?, age, sex, security fields) → token | None |
| `POST /auth/login` | Login → JWT | None |
| `POST /auth/guest` | Guest session token (is_guest=true) | None |
| `GET /auth/me` | Current user profile | Bearer |
| `DELETE /auth/me` | Delete own account (204) | Bearer |
| `PUT /auth/me/password` | Change password | Bearer |
| `PATCH /auth/me/avatar` | Update avatar customization | Bearer |
| `POST /auth/logout` | Invalidate session/cookie | Bearer/cookie |
<<<<<<< HEAD
| *(retired)* `POST /auth/reset/question`, `POST /auth/reset/verify` | Password reset, removed under P0-3 (`de496c2`) | — |
=======
| *(retired)* `POST /auth/reset/question`, `POST /auth/reset/verify` | Password reset, removed under P0-3 (`de496c2`) | None |
>>>>>>> docs/human-voice-b

## Quiz (`routes/quiz.py`: prefix `/quiz`)

| Method & path | Purpose | Auth |
|---|---|---|
| `POST /quiz/pack` | Question pack by filters, with no answers leaked | Optional (cookie/Bearer) |
| `POST /quiz/offline-pack` | Practice pack **with** answer key for device-local grading; no session, seen-history or progress writes; refuses daily packs | Optional (cookie/Bearer) |
| `POST /quiz/check` | Grade a single answer plus feedback | Optional (cookie/Bearer) |
| `POST /quiz/submit` | Grade the full session and persist it | Optional (cookie/Bearer) |
<<<<<<< HEAD
| `GET /quiz/leaderboard?scope=&class_level=&school_code=&limit=` | Leaderboards (global, class, school, weekly, monthly) | — |
=======
| `GET /quiz/leaderboard?scope=&class_level=&school_code=&limit=` | Leaderboards (global, class, school, weekly, monthly) | None |
>>>>>>> docs/human-voice-b
| `GET /quiz/progress` | Per-subject and per-topic progress plus mastery | Bearer |
| `POST /quiz/challenge/create` | Create a head-to-head challenge, returns a 6-letter code | Bearer |
| `GET /quiz/challenge/{code}/questions` | The same question set for every joiner | Bearer |
| `POST /quiz/challenge/{code}/submit` | Submit a challenge score | Bearer |
<<<<<<< HEAD
| `GET /quiz/challenge/{code}/compare` | Challenge leaderboard plus your rank | — |
=======
| `GET /quiz/challenge/{code}/compare` | Challenge leaderboard plus your rank | None |
>>>>>>> docs/human-voice-b

### Live duel relay (`routes/duel.py`: WebSocket)

| Endpoint | Purpose | Auth |
|---|---|---|
| `WS /ws/duel/{code}?nickname=…` | Display-only room for a friend challenge: presence, progress and finish events | Session cookie preferred; sanitised nickname fallback |

Messages are JSON and never carry answers or official scores. The client sends
`progress` (`index`, `total`, `correct`, `score`), `finished` (`score`, `correct`,
`total`) and `ping`. The server sends `joined`, `presence`, `progress`, `finished`,
`left` and `pong`. The relay grades nothing; the official result still comes from
`POST /quiz/challenge/{code}/submit`. See `docs/adr/0002-live-duel-relay.md`.

## Curriculum (`routes/curriculum.py`: prefix `/curriculum`)

| Method & path | Purpose | Auth |
|---|---|---|
| `GET /curriculum/manifest` | Subjects to class levels to topics to sub-topics | optional |
| `GET /curriculum/topics` | Topic list for the selection UI | optional |

## Admin (`routes/admin.py`: prefix `/admin`, admin token required)

| Method & path | Purpose |
|---|---|
| `POST /admin/token` | Admin login, returns an admin JWT valid for 120 minutes |
| `GET /admin/dashboard` | Aggregate stats |
| `GET /admin/users` / `GET /admin/users/{id}` | User list and detail |
| `POST /admin/users/{id}/status` | Activate or deactivate a user |
| `GET /admin/questions` / `POST /admin/questions` | List and create questions |
| `PUT /admin/questions/{qid}` / `DELETE /admin/questions/{qid}` | Update or delete a question |
| `POST /admin/questions/{qid}/active` | Toggle a question active |
| `GET/POST /admin/school-codes`, `PATCH /admin/school-codes/{id}` | School code management |
| `GET /admin/leaderboard` | Leaderboard view across all scopes |
| `GET /admin/monitor` | Live play activity |
| `GET /admin/settings` (+ PUT per key) | System settings |
| `GET /admin/audit` | Audit log |
| `GET/POST /admin/admins`, `POST /admin/admins/{id}/status` | Admin management |
| `DELETE /admin/cleanup/guests` | Purge guest users |
| `GET /admin/export/questions|users|leaderboard|game-history` | CSV exports |

## Environment variables affecting the API

`DATABASE_URL` takes a sqlite:// or postgresql:// URL. `JWT_SECRET` is required and
has no default. `ACCESS_TOKEN_EXPIRE_MINUTES` defaults to 43200, which is 30 days.
`ADMIN_TOKEN_EXPIRE_MINUTES` is 120. `ALLOWED_ORIGINS` configures CORS. The template
lives in `backend/.env.example`.