# User flows

Part of `docs/03-design/`. The primary user journeys, as built. Pages live in
`frontend/src/pages/` and routes are handled by React Router.

## 1. Guest to play (the lowest-friction path, and the design priority)

```
Landing (/)
  → enter nickname + class level, "Play as guest"
  → POST /auth/guest → JWT (is_guest=true)
  → ChooseQuiz (/choose-quiz)
      class (B4–B9/S1–S3/SHS 1–3) → subject (16) → topic → sub-topic
      → mode: free play | daily challenge
  → Quiz (/quiz): 12 questions
      timer per question → select option → POST /quiz/check
      → immediate feedback (correct/wrong + explanation)
      → mascot reacts (celebrate/encourage); streak/combo tracked
  → Summary (/summary): score, accuracy, grade, stat rings, confetti,
      share-card modal (copy / Web Share API)
  → guest results graded but NOT persisted to leaderboards (by design)
```

The guest form explains storage before play. Starting creates a server guest
record. A later signup creates a separate account without the guest scores.
The quiz is 12 questions with a timer on each one. Right after answering, the
player gets immediate feedback and the mascot reacts. On the summary screen the
player sees score, accuracy, grade and stat rings, and can share a card by copying
it or using the Web Share API. Guest results are graded, but by design they are
never written to leaderboards.

## 2. Registered learner

```
Landing → Sign up (nickname, password, class, school code?, age, sex)
  → POST /auth/register → JWT (30 days)
  → same quiz flow as guest, BUT:
      questions exclude already-seen (user_question_seen)
      sessions persist; SubjectProgress/TopicProgress/mastery update
      LeaderboardPeriod buckets (weekly/monthly) update
      badges (24) evaluate on completion (device-local)
  → Profile (/profile): stats, mastery, badge grid
  → Leaderboard (/leaderboard): global/class/school/weekly/monthly
  → Settings (/settings): theme, sound, avatar customization
```

Sign-up asks for a nickname, password, class, an optional school code, age and sex.
The JWT lasts 30 days. The quiz flow is the same as a guest's, with four changes:
packs skip questions the player has already seen, sessions are saved, subject and
topic progress plus mastery update, and the weekly and monthly leaderboard buckets
update. The 24 badges are evaluated when a run finishes, and they are stored on
the device. From there the player opens Profile for stats, mastery and the badge
grid, Leaderboard for the five scopes, or Settings for theme, sound and avatar
customization.

## 3. Friend challenge

```
Challenge (/challenge)
  create: class + subject → POST /quiz/challenge/create → 6-letter code
  share code out-of-band (chat, voice)
  friend joins with code → GET /quiz/challenge/{code}/questions
      (identical question set: deterministic selection)
  both play → POST /quiz/challenge/{code}/submit
  → GET /quiz/challenge/{code}/compare → ranked leaderboard
  codes expire after 24 h
```

The host picks a class and a subject, and the server returns a 6-letter code. The
code is shared outside the app, by chat or voice. A friend enters it and receives
the same question set, because selection is deterministic. Both sides play, submit
their score, and then open the compare screen for the ranked board. Challenge
codes last 24 hours.

## 4. Administrator

```
Admin (/admin): POST /admin/token (admin account, 120-min token)
  Dashboard: users/questions/sessions/activity stats
  Users: search, activate/deactivate, set class/school
  Questions: CRUD, activate/deactivate, filter, search
  School codes: create/update (expiry, max uses)
  Leaderboards, live monitor, settings, audit log, CSV exports
  Roles limit what each admin can do (ROLE_PERMISSIONS)
```

An administrator logs in with `POST /admin/token` and gets a 120-minute token. The
dashboard shows users, questions, sessions and activity. The Users tab supports
search, activating or deactivating an account, and setting class or school. The
Questions tab covers create, read, update and delete, plus activation, filtering
and search. School codes can be created or updated with an expiry and a use limit.
The rest of the admin surface covers leaderboards, the live monitor, settings, the
audit log and CSV exports. Roles decide what each admin can do, through
`ROLE_PERMISSIONS`.

## Edge and failure states (what the flows must handle)

- Backend unreachable: the frontend shows an error boundary and retry messaging.
  This still needs QA verification.
- Pool exhausted, meaning every question has been seen: the repeat cycle resets.
  This is a test case.
- Expired challenge code: the join screen shows a clear error. This is a test case.
- Losing the guest cookie ends access to server progress. Clearing site data can also remove local practice. Neither action requests deletion of the server record.
- Reduced-motion users: all JS-driven animation has to hold still.
  `verify-reduced-motion.mjs` checks this.