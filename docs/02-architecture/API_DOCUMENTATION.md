# API_DOCUMENTATION.md

Part of `docs/02-architecture/`. An endpoint inventory, verified by scanning route decorators: 55 decorators including one WebSocket, as of 2026-11-13. For interactive docs, run the backend and open `/docs`; FastAPI generates the OpenAPI schema automatically.

## Base URL

- Local dev: `http://localhost:8001`. The frontend proxies through `http://localhost:5174`.
- Production: <https://kwizbox-gh.fly.dev>. The web build and the API share an origin. Android and Capacitor builds set `VITE_API_URL=https://kwizbox-gh.fly.dev` explicitly.

## Conventions

- JSON bodies and responses, validated by Pydantic.
- Auth: the JWT is set at login in the HttpOnly `kwizbox_access` cookie. `Authorization: Bearer <JWT>` is still accepted for scripts and tests. Admin routes need a separate admin token from `POST /admin/token`.
- Errors use standard HTTP status codes plus FastAPI error bodies.
- Security invariant: quiz pack responses never include `answer_index` or `explanation` (REQ-QUIZ-002). The one deliberate exception is `POST /quiz/offline-pack`, which returns the answer key so a saved pack can be graded on-device. Offline results are practice-only: no `QuizSession`, XP, seen-history, or leaderboard writes. That endpoint refuses daily challenge packs. See `docs/adr/0003-offline-practice-answer-keys.md`.

## App-level routes (`main.py`)

| Method and path | Purpose | Auth |
|---|---|---|
| `GET /` | Serve the built frontend (SPA entry) | — |
| `GET /health` | Health check returning `{"status":"ok","service":"kwizbox"}` | — |
| `GET /manifest.webmanifest`, `GET /sw.js`, `GET /workbox-{version}.js` | PWA assets | — |
| `GET /media/questions/{file}` | Question diagram SVGs | — |
| `GET /{full_path:path}` | SPA fallback routing | — |

## Auth (`routes/auth.py`, prefix `/auth`)

| Method and path | Purpose | Auth |
|---|---|---|
| `POST /auth/register` | Create an account (nickname, password, class, optional school code, age, sex, and security fields) and return a token | — |
| `POST /auth/login` | Log in and return a JWT | — |
| `POST /auth/guest` | Create a guest session with `is_guest=true` | — |
| `GET /auth/me` | Return the current user profile | Bearer |
| `DELETE /auth/me` | Delete the own account (204) | Bearer |
| `PUT /auth/me/password` | Change the password | Bearer |
| `PATCH /auth/me/avatar` | Update avatar customization | Bearer |
| `POST /auth/logout` | Invalidate the session or cookie | Bearer or cookie |
| *(retired)* `POST /auth/reset/question`, `POST /auth/reset/verify` | Password reset, removed in P0-3 (`de496c2`) | — |

## Quiz (`routes/quiz.py`, prefix `/quiz`)

| Method and path | Purpose | Auth |
|---|---|---|
| `POST /quiz/pack` | Build a question pack from filters, without leaking answers | Optional (cookie or Bearer) |
| `POST /quiz/offline-pack` | Build a practice pack **with** the answer key for device-local grading; no session, seen-history, or progress writes; refuses daily packs | Optional (cookie or Bearer) |
| `POST /quiz/check` | Grade one answer and return feedback | Optional (cookie or Bearer) |
| `POST /quiz/submit` | Grade and persist a session | Optional (cookie or Bearer) |
| `GET /quiz/leaderboard?scope=&class_level=&school_code=&limit=` | Leaderboards across global, class, school, weekly, and monthly scopes | — |
| `GET /quiz/progress` | Per-subject and per-topic progress plus mastery | Bearer |
| `POST /quiz/challenge/create` | Create a head-to-head challenge and get a 6-letter code | Bearer |
| `GET /quiz/challenge/{code}/questions` | Return the same question set to every joiner | Bearer |
| `POST /quiz/challenge/{code}/submit` | Submit a challenge score | Bearer |
| `GET /quiz/challenge/{code}/compare` | Return the challenge leaderboard and the caller's rank | — |

### Live duel relay (`routes/duel.py`, WebSocket)

| Endpoint | Purpose | Auth |
|---|---|---|
| `WS /ws/duel/{code}?nickname=…` | A display-only room for a friend challenge, with presence, progress, and finish events | Session cookie preferred, with a sanitized nickname fallback |

Messages are JSON and never carry answers or official scores. Client message types are `progress` (`index`, `total`, `correct`, `score`), `finished` (`score`, `correct`, `total`), and `ping`. Server events are `joined`, `presence`, `progress`, `finished`, `left`, and `pong`. The relay grades nothing; the official result still comes from `POST /quiz/challenge/{code}/submit`. See `docs/adr/0002-live-duel-relay.md`.

## Curriculum (`routes/curriculum.py`, prefix `/curriculum`)

| Method and path | Purpose | Auth |
|---|---|---|
| `GET /curriculum/manifest` | Return subjects, class levels, topics, and sub-topics | Optional |
| `GET /curriculum/topics` | Return the topic list for the selection UI | Optional |

## Admin (`routes/admin.py`, prefix `/admin`, admin token required)

| Method and path | Purpose |
|---|---|
| `POST /admin/token` | Admin login, returning an admin JWT valid for 120 minutes |
| `GET /admin/dashboard` | Return aggregate statistics |
| `GET /admin/users` and `GET /admin/users/{id}` | Return the user list or one user's detail |
| `POST /admin/users/{id}/status` | Activate or deactivate a user |
| `GET /admin/questions` and `POST /admin/questions` | List or create questions |
| `PUT /admin/questions/{qid}` and `DELETE /admin/questions/{qid}` | Update or delete a question |
| `POST /admin/questions/{qid}/active` | Toggle a question's active state |
| `GET/POST /admin/school-codes` and `PATCH /admin/school-codes/{id}` | Manage school codes |
| `GET /admin/leaderboard` | Return the all-scope leaderboard view |
| `GET /admin/monitor` | Return live play activity |
| `GET /admin/settings/{key}` and `PUT /admin/settings/{key}` | Read or write one system setting |
| `GET /admin/audit` | Return the audit log |
| `GET/POST /admin/admins` and `POST /admin/admins/{id}/status` | Manage admins |
| `DELETE /admin/cleanup/guests` | Purge guest users |
| `GET /admin/export/questions`, `users`, `leaderboard`, `game-history` | Export CSV data |

## Environment variables affecting the API

`DATABASE_URL` (`sqlite://` or `postgresql://`), `JWT_SECRET` (required, with no default), `ACCESS_TOKEN_EXPIRE_MINUTES` (43200, which is 30 days), `ADMIN_TOKEN_EXPIRE_MINUTES` (120), and `ALLOWED_ORIGINS` for CORS. The template lives in `backend/.env.example`.