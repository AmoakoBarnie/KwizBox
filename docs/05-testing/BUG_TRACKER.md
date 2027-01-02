# BUG_TRACKER.md

## 2027-01-02 | Gameplay scoring and recovery

A lost reply could hide a saved Duo score, an account change in another tab could start a quiz for the wrong player, and multiple Daily submissions could earn duplicate credit. The [gameplay audit](GAMEPLAY_SCORE_AUDIT.md) links the recovery, ownership and transaction checks.

## 2027-01-01 | Theme previews and avatar editing

The wardrobe used to replace its undo point before the server confirmed a save. A failed request could make Undo send the same look again. The editor now advances saved history only on success and keeps an unsuccessful trial available to retry. The [wardrobe test](../../frontend/tests/e2e-avatar.mjs) checks both failures.

## 2027-01-01 | Legacy tool safety and repository hygiene

The verification script continued into service control and tunnel startup after failed checks. It is now offline and returns failure for bad topics. Option tools assumed named rows on tuple results. The shared connection now supplies named rows. Regression tests cover linked files, failed writes, export failure, manifest collisions and invalid API replies.

## 2027-01-01 | Live Duel restart protection

The room code restored the same pack, but choices lived only in React until submission. Refreshing after feedback let a player answer again. Rust now commits the first valid choice before sending feedback and checks the complete set at submission. The two-player browser regression covers both sides of Question 11 and a lost reply.

## 2026-12-31 | Equation walkthroughs and topic matches

A numeric answer check excluded reviewed equations whose choices start with “x = ”. The tutor now checks the complete equation and its key before showing a worked solution. Regression tests also distinguish rates from delivery charges, and avoid using acidity advice for amino acids or processor instructions for word processing.

## 2026-12-31 | Generic and unrelated tutor hints

A class-wide opening gave the same advice for unrelated questions. Partial keyword matches could also favour the wrong skill. The tutor now pairs clues and methods, requires complete example terms, and prioritises explicit question wording. Regression cases cover misleading topic labels, short answer words and arithmetic with more than one operation.

## 2026-12-30 | Phase 2.3 | More variety in SHS 1 Mathematics

A random sample of a pool containing 199 similar equations among 271 items could give learners little else. Broad practice now prefers other task types after two such equations per twelve places. Limited fresh choices can still produce more.

## 2026-12-30 | Share image could expose a room code and point to the wrong host

The PNG printed a challenge code in the mode tile and hard-coded a different web address from the copied text. It also stamped the export date on older results. The new renderer receives a public mode label, the configured game link and the recorded play date. Earlier undated rounds omit the date. Regression coverage includes failed duels, an offline pack with different saved filters and byte equality between preview and download.

## 2026-12-29 | Audio controls on narrow phones

At 320 CSS pixels the new sliders button overlapped the crest. The header now reserves space for three controls and reduces the crest on narrow screens. The audio browser regression checks separation at 320, 360, 390 and 414 pixels. A Profile navigation test also caught a conflicting Settings label. The sliders now have the distinct accessible name “Audio controls”. CI exposed a wider Play modes label at 320 px. Its button now has a 100 px maximum width on narrow phones and wraps when needed.

## 2026-12-29 | Calculation workspace gestures

Reproduced in mobile Chromium emulation. With two fingers on the pad, lifting the second could end the first stroke because the capture-loss handler cleared the active pointer unconditionally. The handler now checks the pointer ID. A local browser test verifies the original stroke continues and outside swipes still scroll.

## 2026-12-29 | Learner interface preview

The quiz chooser used its mount-time class even if the account was still loading. Deriving the saved class until a manual choice arrives fixes direct visits and preserves links. Daily feedback now acknowledges the visible tick. The current topic, Next and eligible retries have moved up on short screens. Long passages and expanded answers can still scroll.

## 2026-12-29 | Phase 1.7 | Catalogue regression audit

A successful individual pack did not establish that every advertised choice worked, or that valid paths had not disappeared. The regression test checks both directions against the independent teaching map and exercises shared and specialist modes.

## 2026-12-29 | Phase 1.6 | Daily and Perfect Run eligibility

The browser offered 12-question goals from class labels even for narrow topics and incomplete activities. Recent browser exclusions could also shorten an eligible Perfect Run. The preview uses active pools and the initial goal now follows the same history rules as a repeat.

## 2026-12-29 | Phase 1.5 | Offline choices and diagrams

Low-data choices included image-only topics. Saving questions before checking the media cache could silently replace a playable pack with an incomplete one. The browser test also raced the first worker-controlled navigation in #121.

## 2026-12-29 | Phase 1.4 | Available quiz subjects

An old subject link silently cleared the selection. A single ordinary subject plus an activity-only subject could incorrectly enable All subjects. A failed refresh could leave old choices on screen.

## 2026-12-29 | Phase 1.3 | Duel chat controls

The old chat allowed typing at any age and offered only local mute. Control confirmation now checks the original seat and join time so a replacement player cannot inherit an earlier report or block.

## 2026-12-29 | Inconsistent curriculum filters

Reviewed Free Play, classic modes and the editor drew labels from different sources. The fix uses a reviewed grade-specific map and rejects stale class selections. A test for 60 authored questions admitted a 61st record after the evaporation item moved to Basic 5. The fixture now excludes incoming transfers as well as primary source rows. The full-bank regression separately requires that transfer.

## 2026-12-28 | Phase 1.2 | Snapshot verification

Counts alone could conceal changed progress. The new local check compares rows, requires the release schema and rejects duplicate catalogue and curriculum IDs. The public menus cannot prove a batch is installed.

## 2026-12-28 | Phase 1.1 | Guest progress

The three screens promised device-only storage or permanent retention on signup. The guest form now gives the shared explanation before the play button. Registered accounts keep their own label.

## 2026-12-28 | Calculation integration

The tutor regression fixture loaded stems without their companion hints. It now attaches the public calculation metadata and checks both prompts independently of the answers. The admin screen hid deletion of linked material while the API still accepted it. Linked questions now require the activation switch for withdrawal.

## 2026-12-27 | Daily simulation on a scheduled expansion

Reproduced on unchanged `dd98ac5`. When BS7 English grew from 12 to 17 eligible items on 29 December, the optional simulation expected seven repeats across the two decks and observed ten. The documented overlap minimum applies to a stable deck. The simulation now checks the scheduled additions and tests adjacent windows on the expanded deck, retaining the actual ordered exports for comparison. Daily selection code is unchanged.

## BUG-078 | 2026-12-27 | Profile settings gear covered by the theme switch

The absolutely positioned gear lacked a positioned parent after the header animation ended. Anchoring it to the profile header keeps it separate from the fixed controls. Verified in light and dark modes with a sample learner.

## BUG-077 | 2026-12-26 | Revision stayed available after reload

Fixed on the feature branch. Browser history can restore navigation state on reload. The summary now checks the submitting document’s time origin before offering revision. The gameplay audit reloads a 10/12 summary and checks that the score remains and the button disappears.

## BUG-076 | 2026-12-26 | Quiz results crashed

Fixed on the feature branch. The summary helper read `revisionItems` without accepting it as a parameter. It now accepts the list and defaults to an empty array. Browser coverage includes fresh and restored results, offline practice and duels.

## BUG-075 | 2026-12-25 | Quiz mascot intercepted Next taps

The 390px preview showed an overlapping walking mascot. Chromium traced blocked Next clicks to its canvas. Reserving a separate row and disabling pointer events on the decorative subtree fixed the retry regression.

> Part of `docs/05-testing/`. Known bugs, limitations, and housekeeping items.
> Format: ID · severity · status · description · evidence/fix path.

**Fly production** serves the [homepage update](../06-deployment/RELEASE_2026-12-18_HOME_COPY.md)
at [`237307d0`](https://github.com/AmoakoBarnie/KwizBox/commit/237307d0c296240469177cdbc3b2e8d08293bdeb). A physical recheck of BUG-067, BUG-068, BUG-069 and BUG-071 is open.

## BUG-069 follow-up — Shoulder to fingertips

A piece of the younger girl's original arm protruded from the sleeve.
The moving elbow flattened in deep bends and the fingers had dark bands.
[PR #62](https://github.com/AmoakoBarnie/KwizBox/pull/62) removes the remaining skin under the cuff, lines the opening with
blouse fabric and curves the arm through the elbow. The wrist and fingers
blend into the palm. See the [test results](TEST_RESULTS.md).

## BUG-071 — Mobile background and landing controls · Fixed on Fly, phone review pending

The phone recording showed rectangular glow boundaries and low contrast
over the gold glow. The admin shortcut covered the account card. Missing
font, radius and gradient variables also invalidated styles. [PR #60](https://github.com/AmoakoBarnie/KwizBox/pull/60) restores
those values, uses gradients that fade inside their bounds and moves the
shortcut above the cards. Both themes have browser regression coverage.

## BUG-069 follow-up — Mobile wave

The original skin texture remained on pleats next to the old elbow and
fist. The cut sleeve could show a gap as the new arm rose. [PR #60](https://github.com/AmoakoBarnie/KwizBox/pull/60) remaps
the exposed cloth and joins the sleeve to the upper arm. Projecting the
elbow into screen space keeps the compact tap wave farther from the face.

BUG-069 texture follow-up — A single line of texture samples, glossy
finger pads and a long palm crease made the new hand stand out from
the original. [PR #34](https://github.com/AmoakoBarnie/KwizBox/pull/34) maps a skin patch from the grip, softens the folds
and limits highlights on the waving arm. The original grip is unchanged.

BUG-069 hand detail — The waving wrist looked narrow next to the original
grip. The palm had a straight ridge across the finger bases. [PR #30](https://github.com/AmoakoBarnie/KwizBox/pull/30) adjusted
the wrist and knuckles, reshaped the web and tuned finger curl. A regression
test covers mesh crossings observed during development.

BUG-069 follow-up on 2026-12-17 — Fixed two issues found while testing
tap greetings. The overlapping WebGL canvas intercepted taps on the boy.
Only the walkers' buttons now receive taps within their silhouettes.
The girls' fingertips could cross the right edge during lift and return.
The arm now bends inward as space narrows. Browser and geometry checks
are in the [test log](TEST_RESULTS.md).

BUG-069 follow-up — PR #19 replaces the lighter skin sample and long,
uniformly curled fingers with the bag hand's texture, shorter rounded
digits and separate joints. The bag grip and the original GLB are intact.

## BUG-070 — P1 · Question keys, explanations and class placement · Open

The old answer fixer treated rectangle dimensions as area before checking
for perimeter and confused digits with their values. The maths generator
assumed the first share was smaller. A science import mixed stems, options
and explanations across topics. The [review and SQLite rehearsal](QUESTION_BANK_REVIEW.md)
cover the proposed corrections. Production rollout and further editorial
review are pending.
The Fly build limits new packs to the reviewed catalogue. Keep this
issue open until live verification and the remaining content review.

## Open

| ID | Sev | Status | Issue |
|---|---|---|---|
| BUG-007 | P2 | Provider cleanup pending | The November branch cleanup and credential changes are recorded in the [security notes](../02-architecture/SECURITY_ARCHITECTURE.md#historical-incident-and-follow-up). Verify removal of retained copies privately. |
| BUG-008 | P2 | **Resolved 2026-11-11** (verified, not by this session) | Host system Python user-site had a broken fastapi install (Hermes `--break-system-packages` reinstall, 2026-11-11 09:09). **Recheck 2026-11-11 12:xx:** `/usr/bin/python3 -c "import fastapi, pydantic"` → OK, fastapi 0.162.4 / pydantic 2.9.2 — the user-site set was repaired (by the concurrent session; no record of it). Evidence: TEST_RESULTS 2026-11-11 engagement session. |
| BUG-009 | P1 | **Resolved 2026-11-12** (verified by pytest + live e2e) | **`/quiz/pack` and `/quiz/submit` returned 401 "Not authenticated" to cookie-less callers.** Root cause: `optional_user` depended on `get_token`, which *raises* 401 when no cookie/Bearer is present — so `optional_user` never reached its `return None` path and anonymous guests could not submit a quiz (same family: anon `/quiz/check` and `/quiz/challenge/{code}/compare`). Fix: `optional_user` now reads the cookie/Bearer directly and returns `None` when absent/invalid. Verified: anon pack/check/submit/compare 200, anon `session_id=0`, authed `/auth/me` still 200, unauth `/auth/me` still 401, backend pytest **4/4**, full API e2e **37/37**. Evidence: TEST_RESULTS 2026-11-12. |
| BUG-010 | P1 | **Resolved 2026-11-11** (Group A of engagement upgrades) | **Friend-challenge flow was broken end to end — joining never worked.** 4 defects: (1) `api.challenge.join` POSTed to `/quiz/challenge/{code}/join`, an endpoint that does not exist (join = GET questions) — every join failed with "Invalid or expired challenge code"; (2) Challenge.jsx `loadQuestions` stored the whole response object instead of `res.questions`, so `questions.length` was undefined and the play UI never rendered; (3) Quiz.jsx ignored the challenge entirely and played a default B4/Mathematics pack — the challenge score was never submitted to `/quiz/challenge/{code}/submit`; (4) on a failed `/quiz/check` the last answer was dropped from the submission (stale-closure `submit(answers)`). Fix: join now fetches the deterministic pack; Quiz gets the challenge via nav state (+ `?challenge=CODE` URL mirror so refresh re-fetches); submit posts to the challenge endpoint (server-authoritative) with a client-graded unofficial fallback if submission fails; review data collected from `/quiz/check` during play (challenge submit returns no feedback); best in-quiz streak tracked properly. Evidence: TEST_RESULTS 2026-11-11 (challenge chain e2e, codes `73MSSD`/`746MAV`). |
| BUG-011 | P1 | **Resolved 2026-11-11** (Group A of engagement upgrades) | **Challenges never flipped to `completed`, and T/F questions shipped 4 options.** (1) `submit_challenge_score` marks the submitting player's `ChallengeSession` completed *in memory*, then counts completed players — but sessions run with `autoflush=False` (database.py), so the pending change is invisible to the count query and the second submission never closes the challenge. Fix: explicit `db.flush()` before the count; submitting without a prior join now creates the session as completed. (2) `q_to_public_dict` returned raw `option_a..d` columns — T/F rows store empty strings in C/D, so challenge packs would render 2 empty option buttons. Fix: use the shared `options_from_question` (same packing as `/quiz/pack`). Evidence: TEST_RESULTS 2026-11-11. |
| BUG-012 | P2 | **Resolved 2026-11-12** | Playwright browser version mismatch on this host — installed browsers 1243/1248, library wanted 1254 — blocked all `.mjs` UI e2e scripts. **Fix:** `npx playwright install chromium-headless-shell` (and chromium 1254) installed the matching build; `playwright`/`playwright-core`/`@playwright/test` all 1.65.0. Verified by running route-smoke + 3 UI suites against the live dev server. |
| BUG-013 | P1 | **Resolved 2026-11-12** | **Profile page crashed on load with "Rendered more hooks than during the previous render."** `useState` calls for avatar/saving/saveErr were declared *after* the `if (!user) return` early exit: the first render (session still loading) called 3 hooks, the next called 6. Fix: hoist all state hooks above the early return and sync `avatar` from `user.avatar` with a `useEffect` keyed on the server values. Found by the engagement UI e2e (pageerror capture); re-verified 18/18. Evidence: TEST_RESULTS 2026-11-12. |
| BUG-014 | P2 | **Resolved 2026-11-12** (Group C) | **Summary never restored a cached result on refresh/direct navigation.** `setTriedStorage(true)` was called during render before returning the summary tree; React discards that render on the render-phase update and re-renders into the “No results to show.” branch. The two `useEffect`s also sat below the `!result` early return (hook-order hazard). Fix: read `kwizbox_last_result`/`kwizbox_last_cfg` once in a lazy `useState` initializer, compute `effectiveResult`, move every hook above the early return. Verified by seeding storage and asserting the summary + PNG share card render. Evidence: TEST_RESULTS 2026-11-12. |
| BUG-015 | P2 | **Resolved 2026-11-12** (Group C) | **3D mascots played no animation except walking (T-pose in idle/celebrate/encourage).** GLB clips are `idle_youth_Mascot_Rig`, `celebrate_shs_Mascot_Rig`, etc.; only `walk` is bare. `actions[state]` therefore found nothing for 3 of 4 states. Fix: new `resolveClipName()` (`src/mascotClips.js`) matches exact → starts-with → contains, case-insensitively; `Mascot3D` exposes the started clip as `data-anim` for verification. Unit 9/9, browser e2e resolved `idle_youth_Mascot_Rig` and `walk`. |
| BUG-016 | P1 | **Resolved 2026-11-12** (Group D) | **“Create challenge” always failed with “Not signed in” for signed-in users.** Auth moved to HttpOnly cookies and `AuthProvider.persist()` intentionally sets `token` to `null`, but `Challenge.jsx` still gated creation on `if (!token)`. Removed the dead token guard (the API client already sends `credentials: 'include'`); guest check remains. Found while writing the two-player duel e2e; creator flow now passes and a challenge was created (`39EJQE`). Evidence: TEST_RESULTS 2026-11-12 Group D. |
| BUG-017 | P1 | **Resolved 2026-11-13** (security hygiene) | **Admin password hardcoded in repo.** `backend/curriculum/` scripts (8 files) and `docs/APP_DOCUMENTATION.md` contained the legacy `admin` / `Admin@1234` pair; the password had already been reset during BUG-007 remediation, so it was stale, but publishing plaintext credentials is still unacceptable. Fix: new `backend/curriculum/admin_auth.py` reads `KWIZBOX_ADMIN_USERNAME`/`KWIZBOX_ADMIN_PASSWORD` (or `ADMIN_PASSWORD` for `push_questions.py`); all eight scripts now call it and fail with a clear message when unset. Docs table replaced with a "credentials are not stored here" note; the upgrade plan no longer lists test passwords. Verified: `grep` finds no hardcoded admin password in tracked docs/scripts; patched scripts byte-compile. |
| BUG-018 | P1 | **Resolved 2026-11-13** (test infrastructure) | **Backend pytest was not reliably isolated from the live dev DB.** `test_duel_ws.py` imports `src.database` at module import; depending on pytest's file-import order it could initialise `src.config` before `test_question_types.py` set `DATABASE_URL`, so the live `backend/trivia.db` was used. Consequence: 32 probe questions (`TFProbe`, `OfflinePackProbe`, `DefaultTypeProbe`, `ImgProbe`, …) and 4 `offline_probe_*` users were written to the dev DB, and `test_true_false_pack…` became flaky once a topic pool exceeded the 5-question sample (the just-inserted id could be omitted). Fix: new `backend/tests/conftest.py` sets one throwaway SQLite DB (and `ADMIN_PASSWORD`) before any test module imports `src`, and deletes the file at session end. Verified: two consecutive `pytest tests/ -q` runs pass 8/8 while live DB counts stay at 7,922 questions / 213 users. Evidence: TEST_RESULTS 2026-11-13 (full regression re-run). |
| BUG-019 | P1 | **Resolved 2026-11-13** (policy accuracy) | **Policy pages contradicted the shipped auth and storage model.** Privacy said the JWT is in `localStorage` and “no cookies of any kind are set”; Cookies said “this app sets no cookies”, named `kwizbox_token`, `stem_sound`, and `app_mode` with the wrong purposes, and never named the real `kwizbox_access` cookie / `stem_mute` / `ghana_admin_token`; Privacy still claimed a future PostgreSQL migration although M1 was rejected. Fix: both pages now describe the single HttpOnly `Secure` `SameSite=Strict` session cookie (`kwizbox_access`, 30 days), the real localStorage keys, the offline IndexedDB/Cache Storage, and SQLite-only storage; `policy-facts.mjs` updated to assert the same facts. Evidence: policy-facts 30/30 after the fix. |
| BUG-020 | P3 | **Resolved 2026-11-13** (local data hygiene) | **Settings → Clear Cache removed stale/legacy keys only.** It removed `stem_theme`/`stem_sound` (never written) but left the real `stem_mode`/`stem_mute`/`app_mode`, the offline pack and its media cache. Fix: clear the current keys plus the legacy ones and call `clearOfflinePack()`; the dead `TOKEN_KEY` constant in `auth.jsx` was removed. Verified by `settings-clear.mjs` **6/6**: guest session, 9 storage keys seeded, IndexedDB pack + media cache seeded, all removed, success toast shown. |
| BUG-021 | P3 | **Resolved 2026-11-14** (test infrastructure) | **Two mascot verification scripts produced false failures.** `mascot-render-check.mjs` sampled a WebGL canvas with `drawImage()` after compositing, which returns a blank bitmap when `preserveDrawingBuffer` is off (reported “NOT RENDERING” while `verify-walk-plays.mjs` showed 2/2 canvases animating). `stride-geometry.mjs` required a 6px leg-band swing on both hero mascots, but the female model's dress hides her legs — measured range 2px versus the male's 7px — even though her silhouette changes as much as his (109 vs 113 grid cells a few frames apart). Fix: read the framebuffer directly on the next animation frame; accept either a 6px leg swing or a clear silhouette deformation, and report both metrics. No app code changed. Verified: `mascot-render-check` passes with 143/1123 non-blank samples; `stride-geometry` passes both mascots; `stride-shape` 16.0%; `verify-walk-plays` 2/2. |
| BUG-022 | P2 | **Resolved 2026-11-14** (duel reconnect) | **A duplicate duel socket could wipe the rival's progress board.** Browsers open a second WebSocket during React StrictMode development (and phones can reconnect before the old socket is reaped). The relay stored progress per socket, returned duplicate peers, and broadcast `left` whenever any socket closed — so a fresh empty socket could reset the opponent to “waiting”, and the duel e2e timed out waiting for `1/12` (9/10 checks). Fix in `backend/src/routes/duel.py`: peers are deduplicated per nickname with the most advanced progress; a reconnecting socket inherits the nickname's latest progress; `left` is broadcast only when no socket for that nickname remains. Added a reconnect regression test. Verified: backend 4/4 duel tests (9/9 overall); duel e2e 13/13 on three consecutive runs. |
| BUG-023 | P1 | **Resolved 2026-11-14** (production CSP) | **The backend-served build rendered both 3D mascots untextured gray.** The production static app loads embedded GLB textures through `blob:` URLs, but the API's CSP allowed only `img-src 'self' data:` and `connect-src 'self'`, so every texture fetch was blocked (console: “Connecting to blob:… violates … connect-src”). The same CSP also blocked the Google Fonts stylesheets. Dev at `:5174` was unaffected because Vite does not send the API's CSP. Fix in `backend/src/main.py`: allow `blob:` for `img-src`/`connect-src`/`worker-src`, and allow `fonts.googleapis.com` (styles) + `fonts.gstatic.com` (fonts). Verified: screenshot of `:8001` shows full skin/uniform/bag colours with no CSP or failed-request errors; `route-smoke` 13/13 and guest journey 5/5 against `:8001`; smoke-auth 30/30 with new CSP assertions. |
| BUG-024 | P1 | **Resolved 2026-11-14** (Fly deployment) | **Every public visitor shared one rate-limit bucket.** Fly's proxy connects to the Machine from a private address; the app only trusted localhost/InfinityFree proxy headers, so `request.client` was the proxy for all traffic. The 10/min register limit would therefore throttle the whole site after ten sign-ups, and `last_ip` recorded the proxy. Fix: new `backend/src/middleware.py` (`FlyClientIPMiddleware`) trusts the edge-set `Fly-Client-IP` header after validating it as an IP, and applies `X-Forwarded-Proto`. Verified: 11 guest registrations with distinct `Fly-Client-IP` values all returned 200 and persisted the matching `last_ip`; uvicorn logs show the real client IPv6 for public requests; 3 new unit tests (backend 12/12). |
| BUG-025 | P2 | **Resolved 2026-11-14** (Fly deployment) | **Curriculum manifest was empty in the container.** `backend/src/routes/curriculum.py` hard-coded the absolute dev path `<old-location>/nacca_manifest.json`; in the image the file was absent, so `/curriculum/manifest` returned `{"subjects": []}`. Fix: resolve the path relative to `backend/curriculum/output/` and copy `nacca_manifest.json` into the image. Verified: public `/curriculum/manifest` returns 13 subjects. |
| BUG-026 | P3 | **Resolved 2026-11-14** (Fly deployment) | **Production cache-busting never applied and the injected SW-kill script was CSP-blocked.** `serve_frontend()` hard-coded two old hashed filenames (`index-_Whnn0pU.js`, `index-Ct1LAUFI.css`), so the `?v=` rewrite silently did nothing after later builds; the inline service-worker-kill script also logged a CSP violation. Fix: rewrite every `/assets/*.js|css` URL with the current `_CACHE_BUST`, and add the script hash `sha256-laK5M79dU2kmEnu28ZXHl2GAeyZFGa7Je8au6HKNqpk=` to `script-src`. Verified: public `index.html` serves `?v=...` on both assets; Playwright console has no CSP error (only the expected signed-out `/auth/me` 401). |
| BUG-027 | P1 | **Resolved 2026-11-14** (admin UI) | **Admin login succeeded but the dashboard immediately returned to the login screen.** `frontend/src/api.js` ignored its `token` argument after user auth moved to HttpOnly cookies, so `POST /admin/token` returned 200 but every subsequent admin request (`GET /admin/me`, dashboard, tabs) had no `Authorization` header and got 401. Fix: `request()` now sends `Authorization: Bearer <token>` when a token is supplied (user auth still prefers the cookie), and the leaderboard CSV export uses an authenticated `fetch` + Blob download instead of an `<a href>` that could not carry the header. Verified against the live API: admin login reaches the dashboard (26 users, 7,890 questions), all 8 admin tabs load, and `leaderboard-global.csv` downloads. |
| BUG-001 | P2 | Open | Account recovery gap: password-reset flow retired (P0-3, `de496c2`) because security-question reset was weak; users who forget passwords have no recovery path. Decision needed (email-based? admin-assisted?). |
| BUG-002 | P2 | **Resolved 2026-11-13** (client migration) | **JWT-in-localStorage legacy path.** The client kept a token in React state/localStorage alongside cookie auth. Current code is cookie-only: `api.js` sends `credentials: 'include'` and deliberately ignores its retained `token` argument; `auth.jsx` always sets the token to `null`, and the dead `kwizbox_token` constant was removed. The backend still accepts an `Authorization: Bearer` header for compatibility, but the browser never stores or sends that token. Evidence: `grep` finds no `kwizbox_token` / localStorage token in `frontend/src`; register/guest/full-e2e journeys pass via the HttpOnly cookie. |
| BUG-003 | P3 | Open | `backend/src/models.py.bak_before_pg` tracked in git — stale backup file in source tree; remove in a `chore:` commit (harmless but confusing). |
| BUG-004 | P3 | Open | True/False question type supported by code but 0 rows exist in the live DB (README once claimed 2); decide: seed some or document as unused capability. |
| BUG-005 | P3 | Open | Frontend package name is legacy `ghana-stem-trivia` (cosmetic, affects nothing functional). |

## 2026-12-13 — gameplay repairs deployed in v10

“Deployed v10; CI verified” means the repair was merged, its listed regression
checks passed, and the coordinated frontend/Rust image is serving in production.
[PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4) merged as `6e081792`.
All five jobs passed for artifact source `8fe10643` in
[run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
Fly release v10 completed on December 13, 2026, preserving the existing Machine
and database volume. The real pre-deployment backup/restore and post-deployment
row/schema comparison passed, followed by 15 public HTTP checks and a live
nine-question guest journey with Summary reload, usable Profile and logout.

The per-case automated evidence below remains CI/isolated-test evidence; the
live acceptance did not repeat every fault, race, account or device scenario.
The earlier execution-access block was resolved through normal authorized
access. See the [release record](../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md)
for exact image identities, backup hashes and the bounded live acceptance scope.
Original observations remain in the [additional audit](GAMEPLAY_AUDIT_2026-12-13.md);
executed evidence is append-only in [TEST_RESULTS.md](TEST_RESULTS.md).

| ID | Sev | Status | Fixed behavior / acceptance evidence |
|---|---|---|---|
| BUG-028 | P3 | Deployed v10; CI verified | Built document title is KwizBox; asserted through the actual Rust server. |
| BUG-029 | P1 | Deployed v10; CI verified | A failed answer check preserves selection/time and cannot advance or append a duplicate answer. Transient failures retry; expired/invalid attempts offer restart. Browser regression. |
| BUG-030 | P1 | Deployed v10; CI verified | Shared scoring matches Rust vectors; independent browser expectations check 15+16 normal points and base-only challenge points. |
| BUG-031 | P2 | Deployed v10; CI verified | Original answer time survives response delays and retries; exact submitted body checked in browser. |
| BUG-032 | P2 | Deployed v10; CI verified | Timer freezes at selection and resets for the next question. Browser regression. |
| BUG-033 | P2 | Deployed v10; CI verified | Valid curriculum topic/subtopic deep links survive loading. Browser and helper regressions. |
| BUG-034 | P2 | Deployed v10; CI verified | Offline practice uses shared half-even scoring vectors. Node tests; full offline cold-start is a separate open item. |
| BUG-035 | P2 | **Source fixed; CI verified in draft PR #6; merge/release pending** | Head `9528557` passed all 11 jobs in [run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528), including offline browser 9/9, auth-race 7/7, Rust 173, Node 42 and actual-image checks. No-pack recovery is corrected; legacy migration verifies connected readiness followed by full offline restart. The earlier immediate waiting-to-offline failure remains unexplained. The draft now reconciles main `b003e811` documentation; require its current checks. V11 excludes BUG-035. Merge/deployment remain unauthorized; physical-device acceptance is unrun. [Guide](BUG_035_OFFLINE_IMPLEMENTATION.md), [ADR-010](../07-project-history/decisions/ADR-010-secure-offline-cold-start.md), [evidence](TEST_RESULTS.md). |
| BUG-036 | P1 | Deployed v10; CI verified | WebGL 2 capability detection, lazy renderer and local boundary retain the 2D mascot and usable homepage. Fresh/reload/late-renderer-failure browser checks. |
| BUG-037 | P1 | Deployed v10; CI verified | Bare quiz/admin pages serve the SPA; unknown API descendants keep JSON 404. Rust HTTP and built-app browser checks. |
| BUG-038 | P1 | Deployed v10; CI verified | Logout calls the server, revokes the credential, expires the cookie, and reports failures before clearing identity. Real-cookie reload and mocked failure/retry checks. |
| BUG-039 | P1 | Deployed v10; CI verified | Profile uses the evaluator's newBadges return value. Summary awards in an effect; first-badge-to-Profile browser journey stays usable. |
| BUG-040 | P2 | Deployed v10; CI verified | A guest's explicit signup opens the form, preserves the guest on failure, and creates a separate registered account on success. Copy explains that previous guest scores do not transfer. |
| BUG-041 | P2 | Deployed v10; CI verified | Subject awards use cumulative server progress across classes; lifetime awards use lifetime points. Stored Summary replay adds no counts; unofficial/offline results cannot award account badges. |
| BUG-042 | P1 | Deployed v10; CI verified | Optional auth validates active status and token revocation/epoch. Rust route tests prove invalid credentials never resolve an account while anonymous practice remains available. |
| BUG-043 | P1 | Deployed v10; CI verified | Challenges require a complete unique answer set and valid options, then finalize transactionally. Duplicate/partial/extra/invalid and concurrent requests tested with disposable SQLite. |
| BUG-044 | P1 | Deployed v10; CI verified | Server-issued attempts bind owner/session/config and immutable question order/keys; atomic completion and stored-response replay prevent double credit. Concurrent, rollback, owner, snapshot and real lost-response tests. |
| BUG-045 | P2 | Deployed v10; CI verified | Daily selection ignores history exclusions on both client and server. Rust selection and same-SPA populated-history browser checks. |
| BUG-046 | P2 | Deployed v10; CI verified | Login explicitly selects registered users despite an earlier guest with the same nickname. Actual Rust register/login test. |
| BUG-047 | P1 | Deployed v10; CI verified | Static lookup decodes/validates relative paths and checks canonical containment, including symlinks. Actual Rust router uses temporary marker fixtures; production exploitation was never tested or alleged. |
| BUG-048 | P2 | Deployed v10; CI verified | Global middleware wraps the fallback; pages, assets and API errors receive the security headers. Rust response assertions and built-page CSP check. |
| BUG-049 | P2 | Deployed v10; CI verified | Successful online results start an independent progress refresh; Profile refreshes on entry with visible retry. Delayed refresh cannot hide a committed result. Browser state and actual server checks. |
| BUG-050 | P3 | Deployed v10; CI verified | Summary, share dialog, copied text and PNG use the best answer streak. Actual rendered share/copy/download checks. |
| BUG-051 | P3 | Deployed v10; CI verified | Shared text uses the canonical public app URL, with optional VITE_PUBLIC_APP_URL. Node and browser checks. |
| BUG-026 (Rust regression) | P2 | Deployed v10; CI verified | Recovery JavaScript parses, awaits unregister, preserves query/hash and offline media, and matches its exact CSP hash. Node execution/hash and Rust HTML checks. Earlier Python resolution remains historical. |

### Additional defects found while implementing

| ID | Sev | Status | Finding and repair |
|---|---|---|---|
| BUG-052 | P2 | Deployed v10; CI verified | At 412×915 the share dialog's unwrapped action row put Close outside the viewport. Actions wrap and the dialog scrolls within its height limit; an ordinary browser click now succeeds. |
| BUG-053 | P1 | Deployed v10; CI verified | The frontend sent a challenge object while Rust expects an answer array, producing 422. The URL retains code and the body is answers; mocked wire and real official-score journeys verify it. |
| BUG-054 | P1 | Deployed v10; CI verified | Rust omitted the two public player/school leaderboard endpoints used by the frontend. Restored the Python field/filter contract on both quiz prefixes; eight Rust target tests and the actual built player/school UI pass. |
| BUG-055 | P2 | Deployed v10; CI verified | The default access-token duration treated seconds as minutes before multiplying by 60 again (1,800 days). Corrected the default to 43,200 minutes / 30 days. The newly issued real cookie has Max-Age=2592000; existing signed credentials retain their original expiry. |
| BUG-056 | P1 | Deployed v10; CI verified | The production Rust Dockerfile copied `deploy/trivia-seed.db`, which is absent from a clean checkout and unused by Rust startup. Removed the COPY; the release requires verification and preservation of the existing `/data` volume before deployment. The `rust-image` CI job built and ran the image successfully, verifying migration, frontend, gameplay, maintenance and restart behavior. This does not add fresh-volume seeding. |

### Minor wording follow-ups observed during v10 acceptance

| ID | Sev | Status | Finding and next correction |
|---|---|---|---|
| BUG-057 | P3 | **Open** | The chooser footer always promises “12 questions”, although B4 → Mathematics → Algebraic Expressions → General supplied nine. Actual quiz progression, denominator and scoring correctly used nine. Change `frontend/src/pages/ChooseQuiz.jsx` to say “up to 12” or show the available count. No scoring/data defect was observed. |
| BUG-058 | P3 | **Open** | Settings prefixes any non-SHS class with “JHS”, so the B4 primary-class guest saw “JHS B4”. Use an accurate Primary/JHS/SHS mapping or a neutral class label in `frontend/src/pages/Settings.jsx`; the stored class was unchanged. |

These two copy issues were recorded during the completed release acceptance;
no further application change or rollout was started for them. BUG-035 remains
open separately. Physical Android/iOS acceptance and question-bank content
synchronization are outside the completed release evidence.

Release notes and migration/compatibility details:
[ADR-007](../07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md).

## Constraints (not bugs — environmental facts)

| ID | Topic | Fact |
|---|---|---|
| ENV-001 | bcrypt | Pinned 4.0.1 — newer breaks passlib import (verified on this host). Upgrading requires migrating off passlib first. |
| ENV-002 | Ports | 8000 (MusicApp) and 5173 often busy — backend uses 8001; Vite auto-bumps to 5174. |
| ENV-003 | Emulator | No KVM → TCG software emulation only; Android 14 WebView crashes; use Android 11 AVD `kwizbox_a11`. |
| ENV-004 | sqlite3 CLI | Not installed on host — use `python3 -c "import sqlite3; …"`. |
| ENV-005 | NTFS | Repo on `<local-volume>` (NTFS/FUSE) — slower npm/git; git mitigations set (ADR-002). |
| ENV-006 | Old copies | ~6 stale KwizBox copies exist on this machine (see PROJECT_DISCOVERY §1) — do not touch without owner approval; `~/kwizbox-deploy` is a broken symlink. |

## Fixed (kept for the record)

| ID | Was | Fix |
|---|---|---|
| FIXED-001 | Answer key leaked via `/quiz/pack` | Closed in P0 hardening (answer-key leak) — pack schema omits `answer_index`/`explanation` |
| FIXED-002 | Disabled-login guard missing | Hardening `d17a252` |
| FIXED-003 | Cleartext HTTP allowed on Android config | Hardening `d17a252` |
| FIXED-004 | Credentials in backup files | Sanitized 2026 (roadmap Done) |
| FIXED-005 | Male mascot meshes unskinned (walk had no visible effect); female models unrigged | `models/scripts/skin_unskinned.py`, `rig_female.py` (commits `b7e3e39`, `b32e896`) |
| FIXED-006 | Hero mascots: 200 s crossings, no facing flips, hop-read-as-jump | `HeroStage.jsx` rework (commit `b32e896`) — fixed crossing time, turning, bob/lean |

## 2026-12-13 — CI and dependency repairs

[PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5) is merged as
`291453e0`; [all 11 exact-main CI jobs passed](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652).
Its production frontend dependency changes are deployed in v11. The Rust
binaries and schema remain unchanged; Python changes apply to the retained
parity/rollback implementation. CI checks use disposable services and fixtures;
actual v11 data, public HTTP and browser acceptance are recorded separately.
BUG-057 and BUG-058 remain the existing open UI wording follow-ups.

| ID | Sev | Status | Finding and repair |
|---|---|---|---|
| BUG-059 | P2 | Resolved in main; CI verified | The Node cookie jar interpreted cookie attributes as values, repeated a rate-limit burst and allowed production URLs. Parse separate Set-Cookie fields, send only name/value, verify each login/register/guest response, redact diagnostics, bound bursts and refuse non-loopback targets. Both backend smoke runs pass 37/37; invalid target regression checks run before HTTP. |
| BUG-060 | P1 | Resolved in main; CI verified | Historical differential comparisons could accept matching error responses, ignore extra keys and miss valid populated content; process cleanup was incomplete and normal submit had no Rust attempt. Require positive statuses/known fixtures, symmetric comparison, issued capability/order, known grade and stored totals; use disposable DBs and bounded cleanup. Fourteen live-service checks and eight harness failure-path tests pass. |
| BUG-061 | P1 | Frontend deployed v11; CI audits passed | Existing Python/frontend dependencies had published advisories and CI did not scan all three ecosystems. Apply patched compatible packages, PyJWT token library replacement, narrowly tested Capacitor CLI adapters, and remove an unused PWA build dependency. Rust/npm/Python audits reported zero findings in the recorded exact-main run. Full browser/image validation remains recorded separately in TEST_RESULTS. |
| BUG-062 | P1 | Resolved in main; hosted Python regressions passed | Python duel disconnect cleanup could be cancelled before it sent departure/presence notifications, leaving the surviving TestClient socket waiting indefinitely. The regression job hung in [run 49109939735](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49109939735) although nine other jobs passed; a previous 19-test pass did not expose the race. Keep synchronous room removal, shield only awaited notification cleanup with a one-second deadline, and propagate cancellation afterwards. Pin the already-resolved `anyio==4.16.0` directly. Both new deterministic cancelled-disconnect/stalled-peer tests fail before the fix and pass afterwards; all 21 Python tests pass locally in 2.83 seconds. CI adds stack diagnostics and a bounded pytest deadline. This affects the retained Python parity/rollback runtime. The serving Rust binary is identical in v10 and v11; the exact-main hosted Python job passed in run 49111491652. |

The CI package's tracked-production-seed premise is superseded by the current
Rust image contract. The image tests use synthetic data and do not establish
new-volume content provisioning or production release. See
[RUST_CI_IMPLEMENTATION.md](RUST_CI_IMPLEMENTATION.md).

## 2026-12-13 — 3D-only mascots

BUG-063 (P2) — The v11 homepage showed SVG characters without WebGL 2.
A renderer failure also persisted the 2D choice, and overlapping 320 px
walkers overflowed mobile screens. [PR #7](https://github.com/AmoakoBarnie/KwizBox/pull/7)
uses the same GLBs on both renderers and separates the walkers. Verified
locally, including context loss. This supersedes the fallback design in BUG-036.

## 2026-12-14 — Walking in place and sliding

BUG-064 (P2) — Horizontal position and the in-place clip ran independently.
Quiz feedback could reset position or stretch the character. The shared
controller now plants one shoe while the other swings. The mesh regression
checks sole motion through turns and verifies ground clearance on all four GLBs.

## 2026-12-14 — Leg and uniform deformation

BUG-065 (P2) — The old rig estimated both knees from the ankle locations.
This exaggerated the bend of the staggered senior model. Opposing thigh
weights pulled small triangles apart at the inseam and adjacent shoes
intersected during a turn. Fit both legs separately, blend the fabric,
solve pelvis height from both legs and turn around the shoe centres.
Verified on all four walking meshes.

## 2026-12-14 — Heel landing and toe push-off

BUG-066 (P2) — A fixed pivot and immediate forward travel lifted the
whole shoe during weight transfer. Blending the shin and thigh directly
also pinched bent knees. The walk now uses a contact profile per shoe,
a short period of double support and an intermediate knee rotation.

## 2026-12-14 — Leg alignment when changing direction

BUG-067 (P2) — Deployed 2026-12-16, physical phone check pending. The knee
followed the torso while the shoe stayed planted or faced the next
step. Turn the bend plane with the shoe and swivel the two leg segments
about their fitted axes. The v14 rig fails all four new alignment tests.
See TEST_RESULTS for the limits of the simulation.

## 2026-12-14 — Apparent bend above the sock

BUG-068 (P2) — Deployed 2026-12-16 from PR #11. The skirt’s height-based
weights pulled the visible knee toward the pelvis during swing.
Use the distance from the fitted knee to distinguish cloth from leg.
The new joint-surface tests fail against the initial turn correction
and pass with the updated weights. Physical verification of the fix
remains open.

BUG-069 (P2) — Deployed 2026-12-16 from PR #13. The younger girl's
closed hand shared geometry with her skirt. Rotating the forearm left
the fingers curled. The walking copy now has a fitted palm, a separate
wrist and a relaxed finger pose. Regression tests check the palm
direction, wrist sweeps, hand clearance and quiz isolation. Visual
review on a physical iPhone remains open.

BUG-069 follow-up — PR #17 joined the five digits to the palm. The
earlier hand had overlapping shapes and a uniform curl. The longer
fingers initially crossed the right edge by 0.21 CSS px at a track
width of 267 px. Bringing the forearm in during the return fixed the
clipping test. An inner fabric panel covers the old seam beside the
lowered hand. Physical device review remains open.

## BUG-072 — Web duel entry and finish visibility · Fixed in source

The challenge route existed but lacked a normal menu entry. A rival leaving
for Summary cleared the finish message. Home, Play and Choose Quiz now
open the same room flow. The browser regression covers both players and
checks that a finish remains visible after navigation.

## BUG-073 — Duel rankings unavailable after submission · Fixed in source

Summary linked to the general leaderboard. The room view depended on
loading questions, which closes once both players finish. It also labelled
the creator as the viewer, and the first row could show rank zero. One
shared comparison view now handles the results screen, lobby and code lookup.

## BUG-074 — SHS learners missing from signup · Fixed in source

The signup, guest, duel and class leaderboard pickers each listed only
six basic classes. They now share the nine levels already supported by
the server. The account form also shows the selected stage's 3D model.

## 24 December 2026 · Reviewed practice topics

The previous selector narrowed both topic and subtopic to the first alphabetical option. Several one-question labels described individual prompts. The practice view now groups related questions, keeps valid deep links and starts broad. Existing offline packs can retain earlier labels.
