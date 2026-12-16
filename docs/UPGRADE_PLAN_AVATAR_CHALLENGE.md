# Upgrade Plan: Avatar Customization and Challenge Head-to-Head

Logged 2026-09-11. Not applied yet, planning only.

## UPGRADE 8: Avatar and Profile Customization

### What it is

Signed-in users pick an avatar skin tone, hat, and accessory. The choice is stored on the User model, and the Mascot component renders the personalized avatar everywhere it already appears (Landing, Play, Quiz, Summary, ChooseQuiz, and Challenge).

### Why it matters

Small personalization increases kid retention. The Mascot is the app's main character and already appears throughout the UI, so making it "theirs" gives users a reason to come back and show their friends.

### What exists today (starting point)

- `Mascot.jsx` is pure inline SVG and already supports `gender` (male or female) as a visual variable. This is the rendering foundation we build on.
- The User model has nickname, class_level, school_code, and is_guest, with no avatar fields yet.
- The auth context (`auth.jsx`) exposes the `user` object. It will carry the new avatar fields once the model and API are updated.
- The Profile page (`Profile.jsx`) exists and is the natural home for avatar settings.

### Fields to add to the User model (`backend/src/models.py`)

- `avatar_skin`, a String(20) defaulting to "warm". This is the skin tone option. Options: warm (currently #a86b3c), deep, light, and cool, for 4 tones.
- `avatar_hat`, a String(20) defaulting to "none". This is headwear. Options: none, kente_cap, school_cap, beanie, and sun_hat, for 5 options.
- `avatar_accessory`, a String(20) defaulting to "none". This is an item. Options: none, glasses, watch, necklace, school_bag (the bag strap already exists, so make it toggleable), and bow_tie, for 6 options.
- `avatar_gender`: keep the existing gender logic but move it to a stored field so the profile can set it. Gender is currently passed per-render. Storing it means the avatar stays consistent everywhere without passing the prop each time.

That is 4 columns in total. All are nullable=False with sensible defaults, so existing users get the current look without any migration fuss.

### Mascot.jsx changes (the rendering layer)

Mascot currently takes `({ state, size, gender, classLevel, walking })`. After the upgrade it takes `({ state, size, avatar, classLevel, walking })`, where `avatar` is an object: `{ skin, hat, accessory, gender }`.

The component becomes a compositor: it renders the base body (same as today), then layers optional SVG groups based on `avatar`:

1. **Skin tone.** The head circle and the arm and hand fills currently use a hardcoded `#a86b3c`. Replace that with `skinColor` computed from `avatar.skin`. Four tones:
   - warm: #a86b3c (current)
   - deep: #6b3a1f
   - light: #d4a574
   - cool: #8d6e63

2. **Hat layer.** A new SVG group rendered above the hair, below or around the head, positioned at cx=60 cy=22 (top of head). Five variants:
   - none: nothing
   - kente_cap: a small Kente-pattern cap (reuse the kente pattern already in Mascot's `<defs>`)
   - school_cap: a peaked school cap (navy with a gold button)
   - beanie: a knit beanie (slate with a folded brim)
   - sun_hat: a wide-brim sun hat (straw or tan)

   Each is its own `<g>` with a `showHat` conditional. Position all hats at `transform-origin: 60px 22px` so they scale consistently.

3. **Accessory layer.** A new SVG group rendered on the body. Six variants:
   - none: nothing
   - glasses: round frames over the eyes (two circles plus a bridge arc)
   - watch: a small circle on the left wrist (the left arm rect area)
   - necklace: a thin chain and pendant below the collar
   - school_bag: toggle the existing satchel-strap path on or off (already in the SVG; make it conditional on `avatar.accessory === 'school_bag'`)
   - bow_tie: a small bow at the collar

   Each accessory is a `<g>` with a `showAcc` conditional.

4. **Gender.** Keep the existing male and female hair paths. Move the `isFemale` ternary into a function of `avatar.gender`. Nothing new here, just wired through the avatar object.

5. **Defaults for existing users.** If `avatar` is undefined or all fields are default, render exactly the current Mascot. That means no visual change for existing users. This matters: the upgrade must not change the look of the app for anyone who has not chosen an avatar.

### Profile page changes (`frontend/src/pages/Profile.jsx`)

Add an "Avatar" section to the Profile screen:

- Skin tone picker: 4 swatches (circles showing the actual skin tone color)
- Hat picker: 5 small inline SVG thumbnails of each hat option (render a mini Mascot with hat, or simpler, an icon plus label)
- Accessory picker: 6 swatches
- Gender toggle: male or female (if we store gender)
- A "Save" button that POSTs to a new backend endpoint to update the user's avatar

The picker UI should show a live preview: a small Mascot render that updates as the user picks options. This is the "try before you buy" moment. The preview reuses the same Mascot component with the chosen `avatar` object, so no separate preview code is needed.

### API changes (backend)

- New endpoint: `PATCH /auth/me` (or `/user/avatar`), which updates the current user's avatar fields. Body: `{ skin?, hat?, accessory?, gender? }`. It returns the updated user object or just the avatar fields.
- The existing `GET /auth/me` already returns the user. After the model change it will include `avatar_skin`, `avatar_hat`, `avatar_accessory`, and `avatar_gender`. The frontend reads these on login and stores them in the auth context.

### Auth context change (`frontend/src/auth.jsx`)

The `user` object in the auth context should carry `avatar` (the object) once the API returns it. `login()` already sets `user` from the `/auth/me` response. Make sure the response shape includes the new fields and the context surfaces them. No separate "load avatar" step is needed; it comes with login.

### Where the avatar is consumed (pass `avatar` through)

Every place that renders `<Mascot>` currently passes `gender` explicitly. After the upgrade, replace per-component `gender` props with a single `avatar` prop from the auth context. Files to touch:

- `Landing.jsx`, Mascot on landing (no gender prop today, so it uses the default male)
- `Play.jsx`, Mascot with `state="thinking"` and `size={100}`
- `Quiz.jsx`, Mascot with `state={mascot}` and `size={76}` and `gender="female"`
- `Summary.jsx`, Mascot with `state={celebrate?...}` and `size={130}` and `gender="female"` and `walking={celebrate}`
- `ChooseQuiz.jsx`, Mascot with `state="thinking"` and `size={80}`
- `Challenge.jsx`, possibly a Mascot in the challenge UI (check current usage)

The cleanest path: add `avatar` to the auth context `user` object, then in each Mascot consumer read `user.avatar` and pass it. For logged-out or guest users, pass a default avatar (warm skin, no hat, no accessory, and gender from the context default) so nothing breaks.

### Migration and backward compatibility

- DB migration: `ALTER TABLE users ADD COLUMN` for each of the 4 new fields with defaults. Existing users get the defaults, so there is no visual change.
- The `Avatar` object in the frontend should be backward-compatible. If the API returns a user without avatar fields (old client, or during rollout), the frontend defaults to the current look.
- Guest users: no avatar is stored, because guests are device-only. They see the default mascot. Optionally, guests could pick a temporary avatar stored in localStorage, but that is a later enhancement, not part of this first pass.

### Scope of the first pass (MVP)

- 4 model fields
- 1 PATCH endpoint
- Profile page avatar section with a live preview
- Mascot compositor (skin, hat, and accessory layers)
- Pass avatar through the auth context to all Mascot consumers
- Default avatar for guests and unset users

### Out of scope for the first pass

- Guest localStorage avatar (later)
- Animations that differ per avatar (later, same walk cycle for all)
- Avatar in leaderboards or summary cards as a tiny avatar circle (later, nice to have, not needed for the core "your mascot is yours" feeling)
- More than 4 skins, 5 hats, or 6 accessories (fine-tune later based on what kids actually pick)

---

## UPGRADE 9: Challenge Mode, Friend Codes, and Head-to-Head

### What it is

Make the existing challenge flow feel like a real social game:

1. When you create a challenge, you get a share card, not just a text code. The card has the code, a QR, and a deep link you can send to a friend.
2. When your friend joins and both of you finish, you see a head-to-head comparison card: you versus your friend, side by side, with who won, not just a ranked leaderboard.

### What exists today (starting point)

**Frontend (`Challenge.jsx`)**

- Create tab: pick class plus subject, then `POST /challenge/create` and get a 6-letter code. Show `CodeDisplay` (big code text and a copy button).
- Join tab: enter a code, then `GET /challenge/{code}/questions` to load the questions.
- Play: navigate to `/quiz` with `challengeCode` in state.
- Compare tab: `GET /challenge/{code}/compare` shows the `LBRow` leaderboard list.
- The `CopyButton` component already exists (clipboard write plus a "Copied" toast).
- A 4-step "How it works" panel already explains the flow.

**Backend (`challenge.py`)**

- `POST /challenge/create` generates a 6-character code and picks 12 questions by seed (deterministic: same class and subject means the same questions every time). It returns the code and meta.
- `GET /challenge/{code}/questions` returns the 12 questions for that code.
- `POST /challenge/{code}/submit` scores the submission, creates a QuizSession, and marks the challenge completed when 2 or more users have submitted in the window.
- `GET /challenge/{code}/compare` returns completed sessions joined with user nickname, class_level, score, correct, total, accuracy, and an is_creator flag.

**Gaps**

1. The share step is a text code only, with no QR, no deep link, and no "send to friend" UI.
2. Compare shows a leaderboard table, not a "you versus friend" head-to-head card.
3. The "awaiting" state after create is just "share this code", with no prompt to share and no visual card to share.

### Part A: Share card (create step)

When a user creates a challenge and gets the code, show a share card instead of just `CodeDisplay`. The card is a visual object the user can share.

**Share card contents**

- The 6-letter code, big and prominent (already in `CodeDisplay`, so keep it).
- A QR code encoding the deep link (see below), so a friend with a phone can scan instead of typing.
- A deep link URL: `https://<tunnel_or_domain>/challenge/join/<code>`. This is the shareable link. When opened, it reads the code from the URL, fills the join input, and the user clicks "Join" (or auto-joins if a token is present).
- The subject and class label (already in challenge-meta, so keep it).
- A "Copy link" button (copies the deep link) and a "Copy code" button (already in `CopyButton`, so keep it).

**QR code generation**

- Use a lightweight QR library. Options: the `qrcode` npm package (no canvas dependency issues in the browser) or a CDN SVG QR. The QR encodes the deep link.
- Render it as an inline SVG in the share card so it is shareable, not a canvas blob.
- Size: about 100x100 px in the card.

**Deep link route**

- Add a React Router route, `/challenge/join/:code`, which renders a small "Join Challenge" screen. The screen pre-fills the code input with the URL param and focuses it, with a big "Join" button. If the user is signed in, optionally auto-load the questions on click.
- This route is public (no auth required to view it). The auth check happens when the user actually submits or joins.
- Optionally add a plain `/challenge/<code>` redirect that lands on the join screen too (a shorter URL).

**"Send to friend" actions on the share card**

- Copy link (clipboard).
- Copy code (already exists).
- Optionally `navigator.share()` when available on mobile (the native share sheet). This is the best mobile UX. Wrap it in a try/catch and fall back to copying the link.
- The share card should have a "Done" or "I shared it" button that returns to the awaiting state or to Play.

**Visual design of the share card**

- Make it feel like a real invite: a card with the code as the hero element, the QR in a corner, the subject and class as a label, and action buttons.
- Use the existing `card` glass style plus the Ghana palette for accent.
- Add a subtle "Share with a friend" heading so the purpose is clear.

### Part B: Head-to-head comparison card (compare step)

After both players have submitted, show a head-to-head card instead of or in addition to the leaderboard table.

**What the card shows**

- Two columns: "You" and "Your friend" (or "Player 1" and "Player 2" if the names are awkward).
- Each column shows:
  - The player's avatar or mascot, or the nickname
  - Score in points
  - Correct out of total (for example "9/12")
  - Accuracy percent
  - Best streak during that challenge (if captured; the current submit endpoint does not record per-question streaks, see the data gap below)
  - A grade emoji (already in `LBRow`: star, thumbs-up, book, open book, or flexed bicep based on accuracy)
- A winner banner at the top: "You won", "Your friend won", or "It's a tie", determined by score or by correct count as the tiebreak.
- A "Play again" or "New challenge" call to action.

**Data the compare endpoint must return for head-to-head**

Today `GET /challenge/{code}/compare` returns a list of sessions with:
`session_id, nickname, score, correct, total, accuracy, class_level, is_creator`

For a clean head-to-head we need exactly 2 players. The current logic marks a challenge "completed" when 2 or more users submit, so by the time compare is called there are at least 2. The frontend already filters to the challenge's players.

**What is missing for a great head-to-head**

1. **Per-question results for the challenge**: `submit` currently records only the aggregate (correct_count and total_pts) in a QuizSession. It does not store which questions were answered correctly. To show "you both got Q3 right" or "you got Q3, your friend did not", we need per-question answer records.
   - This is a real backend addition: either add an `ChallengeSessionAnswer` model (challenge_code, user_id, question_id, selected_index, is_correct), or record the answers in the existing QuizSession as a JSON blob.
   - Without this, the head-to-head is score-only, which is still valuable but less rich. Recommendation: the first pass shows score, correct, accuracy, and streak; a second pass adds per-question comparison if it is worth the complexity.
2. **Best streak per challenge**: the submit endpoint does not compute or store a per-challenge streak. The streak during play in `Quiz.jsx` is local state. To show "your best streak in this challenge: 5", we would need to capture it at submit time. The Quiz component already tracks `streak` state, so we would pass it into the submit payload.
   - Data gap: `POST /challenge/{code}/submit` takes `answers: list[AnswerSubmission]` (question_id plus selected_index) and `duration_seconds`. It does not take `streak`. Add a `max_streak` field to the submit body, store it on the QuizSession (add a `max_streak` column or put it in a JSON field), and surface it in compare.
3. **Which player is "you"**: the compare endpoint returns `is_creator` for the session's user, and the frontend already uses this in `LBRow`. For head-to-head, match `is_creator === true` to "you" if the viewer is the creator; otherwise match by the viewer's own user ID. The compare response should include the current user's session so the frontend knows which column is "you".

### Part C: Flow polish (UX, no backend)

1. **Awaiting state after create**: currently it shows the code plus "Load my questions" and "Create another". Upgrade to a share card (see Part A) plus a clear "Waiting for your friend to join..." message and an "I'm ready, waiting" state. When the friend joins (by poll or just on click), both proceed.
2. **Join flow**: after entering a valid code, show a "You're in! Your friend created a Class B6 Science challenge. Load your questions when ready." screen before the quiz starts, which sets expectations.
3. **Post-quiz, pre-compare**: after submitting, show "You finished! Waiting for your friend to finish so you can compare..." as a polling or manual-refresh state. Currently the flow goes submit then compare, which may be empty if the friend has not submitted. Add a "Check again" button and a "waiting" state.
4. **Tie or no contest handling**: if scores are equal, show "It's a tie" rather than "Player 1 won". The comparison logic should handle this.
5. **Expired or complete challenge join**: if someone tries to join an expired or completed challenge, show a friendly "This challenge has ended. Create a new one!" message instead of a raw error.

### Backend changes (`challenge.py` plus `models.py`)

1. **Submit: accept `max_streak`** by adding it to `AnswerSubmission` or to a new body field. Store it on the QuizSession (add a `max_streak` column, Integer, default 0). Surface it in the compare response.
2. **Compare: return the viewer's own entry** so the response includes a flag or the current user's session, letting the frontend pick "you" versus "friend". It currently returns all sessions; the frontend can match by `user_id` if we return user_id too. It currently returns nickname but not user_id, so add `user_id` to the compare response.
3. **Optional, second pass: per-question challenge answers** by adding a model or JSON column to record per-question correctness for a challenge, so the head-to-head can show a question-by-question comparison. Defer to v2 unless the user wants it now.
4. **Optional: challenge status polling** by adding a lightweight endpoint `GET /challenge/{code}/status` that returns `{ has_2_players, completed, my_submitted }`, so the "waiting" UI can poll without fetching the full compare every time. Low cost, good UX. Defer to v2 if not needed.

### Frontend changes (`Challenge.jsx` plus new components)

1. **Share card component** (`ShareCard`, or inline in `Challenge.jsx`) that renders the code, QR, deep link, copy buttons, and subject/class label. Show it in the `awaiting` mode after create.
2. **QR code**: use a QR library to render the deep link as inline SVG.
3. **Deep link route**: add `/challenge/join/:code` to the router (`App.jsx`), with a small `JoinChallengeScreen` component that pre-fills the code.
4. **Head-to-head card component** (`HeadToHead`, or inline): two columns, winner banner, and stats. Show it in `compare` mode after both players have submitted.
5. **Compare mode upgrade**: keep the leaderboard table (it is useful for 3 or more players), but when there are exactly 2 players, lead with the head-to-head card.
6. **Waiting states**: "waiting for friend to join" and "waiting for friend to finish" states with a "check again" action.
7. **`navigator.share`** on the share card: try native share and fall back to copy.
8. Pass the viewer's `user_id` and `token` into compare so the backend can mark "you" in the response, or let the frontend match locally if `user_id` is returned.

### Router changes (`App.jsx`)

- Add route `/challenge/join/:code` to `JoinChallengeScreen`.
- Optionally: `/challenge/:code` redirects to `/challenge/join/:code`.

### Deep link format

- Production or tunnel: `https://<hostname>/challenge/join/<code>`
- Local dev: `http://localhost:5173/challenge/join/<code>`
- The QR encodes whichever hostname is current. In local dev the QR is less useful (you cannot scan from another device on localhost), but the copy-link button still works for testing. In the tunnel, the QR is fully functional.

### MVP scope for the first pass

- Share card with code, QR, deep link, copy buttons, and `navigator.share`
- `/challenge/join/:code` deep link route
- Head-to-head card for a 2-player compare (score, correct, accuracy, grade, and winner banner), using existing compare data plus `max_streak` if added
- Add `max_streak` to submit and compare (1 model column plus 1 body field)
- Add `user_id` to the compare response so the frontend knows who is "you"
- Waiting states for "friend joining" and "friend finishing"
- Keep the existing leaderboard table for 3 or more players

### Out of scope for the first pass

- Per-question head-to-head comparison (needs a new data model, defer to v2)
- Real-time updates (WebSockets or polling), using manual "check again" plus an optional status endpoint in v2
- Challenge rooms with 3 or more head-to-head brackets, since the leaderboard table already handles 3 or more; head-to-head is specifically for 1-on-1
- Animated win celebration beyond the existing Confetti (the Summary already has Confetti for perfect scores, so reuse it or add a small "You won" animation)

---

## Cross-cutting notes (both upgrades)

### Reuse what exists

- `Mascot.jsx` is the rendering base for avatars. Do not build a separate avatar component. Extend Mascot to be a compositor.
- `CopyButton` and `CodeDisplay` already exist in `Challenge.jsx`. Reuse them for the share card, and do not rewrite clipboard logic.
- `LBRow`, `fadeUp`, and pop variants already exist in `Challenge.jsx`. Reuse them for the head-to-head card.
- The Ghana flag palette and glass card style already exist in `styles.css`. Use them for the share card and the head-to-head card.

### Auth context is the delivery mechanism for avatars

Once avatar fields are on the User model and returned by `/auth/me`, the auth context `user` object naturally carries them. Every Mascot consumer reads `user.avatar`, with no separate "load avatar" flow. For guests and not-yet-logged-in users, use a default avatar object so Mascot never receives undefined.

### Test users for development

- Use two locally created accounts (or the Playwright suites' throwaway `e2e_*` users), one to create a challenge and the other to join it. Never commit their passwords; create them with the register form.
- The challenge flow needs two signed-in users to test end to end. Use incognito or two sessions.

### Things to verify after each upgrade

**Avatar**

- Existing users (`peswa`, `testuser`) see the default mascot after the upgrade (no visual change until they pick an avatar).
- New avatar picks save and persist across login, logout, and refresh.
- The avatar renders correctly in all 6 Mascot consumers (Landing, Play, Quiz, Summary, ChooseQuiz, and Challenge).
- Guest users see the default mascot (no crash from a missing avatar).

**Challenge**

- Create and then see a share card with the code, QR, deep link, and copy buttons.
- The deep link `/challenge/join/<code>` pre-fills the code and focuses the input.
- Two users (`peswa` creates, `testuser` joins via code) both load the same 12 questions.
- After both submit, the head-to-head card shows both players with a winner.
- `navigator.share` on mobile attempts native share, with a graceful fallback to copy.
- An expired or completed challenge gives a friendly message, not a raw error.

### Dependencies

- QR code: the `qrcode` npm package (or equivalent) for the share card. No other new runtime dependencies for either upgrade.
- Avatar: no new dependencies, just a pure SVG compositor in `Mascot.jsx`.
- Head-to-head: no new dependencies, just component work plus a small model and endpoint additions.

---

## Where to touch

### Upgrade 8 (Avatar)

- `backend/src/models.py`, add 4 User columns
- `backend/src/routes/auth.py`, add the `PATCH /auth/me` (or `/user/avatar`) endpoint
- `backend/src/routes/quiz.py` or a new user route, whichever owns user CRUD; check where admin user-edit lives so avatar editing stays consistent
- `frontend/src/auth.jsx`, surface avatar in the user object
- `frontend/src/components/Mascot.jsx`, compositor with skin, hat, and accessory layers, and an avatar prop instead of a gender prop
- `frontend/src/pages/Profile.jsx`, avatar picker section with a live preview
- `frontend/src/pages/Landing.jsx`, `Play.jsx`, `Quiz.jsx`, `Summary.jsx`, `ChooseQuiz.jsx`, and `Challenge.jsx`, pass `user.avatar` to Mascot instead of a per-component gender prop

### Upgrade 9 (Challenge)

- `backend/src/routes/challenge.py`, add `max_streak` to the submit body and store it, add `user_id` to the compare response, and optionally add `/challenge/{code}/status`
- `backend/src/models.py`, add the `max_streak` column to QuizSession (and optionally a `ChallengeSessionAnswer` model for v2 per-question comparison)
- `frontend/src/pages/Challenge.jsx`, share card, head-to-head card, waiting states, and `navigator.share`
- `frontend/src/App.jsx`, add the `/challenge/join/:code` route
- New: `frontend/src/pages/JoinChallengeScreen.jsx` (or inline in `Challenge.jsx`)
- New: QR code (using the `qrcode` npm package) for the share card