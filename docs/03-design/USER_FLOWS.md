# USER_FLOWS.md

Part of `docs/03-design/`. The primary user journeys, as built. Pages live in `frontend/src/pages/`, and routes go through React Router.

## 1. Guest to play, the lowest-friction path and the design priority

```
Landing (/)
  → enter nickname and class level, choose "Play as guest"
  → POST /auth/guest → guest session cookie (is_guest=true)
  → ChooseQuiz (/choose-quiz)
      class (B4–B9, S1–S3, SHS 1–3) → subject (16) → topic → sub-topic
      → mode: free play or daily challenge
  → Quiz (/quiz): 12 questions
      timer per question → select an option → POST /quiz/check
      → immediate feedback (correct or wrong, plus an explanation)
      → the mascot reacts (celebrate or encourage); streak and combo are tracked
  → Summary (/summary): score, accuracy, grade, stat rings, confetti,
      share-card modal (copy or Web Share API)
  → guest results are graded but not persisted to leaderboards, by design
```

## 2. Registered learner

```
Landing → sign up (nickname, password, class, optional school code, age, sex)
  → POST /auth/register → HttpOnly session cookie (30 days)
  → same quiz flow as a guest, but:
      questions exclude already-seen ones (user_question_seen)
      sessions persist; SubjectProgress, TopicProgress, and mastery update
      LeaderboardPeriod buckets (weekly and monthly) update
      badges (24) are evaluated on completion, device-local
  → Profile (/profile): stats, mastery, badge grid
  → Leaderboard (/leaderboard): global, class, school, weekly, monthly
  → Settings (/settings): theme, sound, avatar customization
```

## 3. Friend challenge

```
Challenge (/challenge)
  create: class + subject → POST /quiz/challenge/create → 6-letter code
  share the code out of band (chat or voice)
  friend joins with the code → GET /quiz/challenge/{code}/questions
      (identical question set, through deterministic selection)
  both play → POST /quiz/challenge/{code}/submit
  → GET /quiz/challenge/{code}/compare → ranked leaderboard
  codes expire after 24 hours
```

## 4. Administrator

```
Admin (/admin) → POST /admin/token (admin account, 120-minute token)
  Dashboard: users, questions, sessions, and activity stats
  Users: search, activate or deactivate, set class and school
  Questions: CRUD, activate or deactivate, filter, search
  School codes: create and update (expiry, max uses)
  Leaderboards, live monitor, settings, audit log, and CSV exports
  Roles limit what each admin can do (ROLE_PERMISSIONS)
```

## Edge and failure states, what the flows must handle

- Backend unreachable: the frontend error boundary and retry messaging need verification in QA.
- Pool exhausted (all questions seen): the repeat cycle resets. This is a test case.
- Expired challenge code: show a clear error on join. Test case.
- Guest localStorage cleared: progress is gone by design, and the UI should say so.
- Reduced-motion users: all JavaScript-driven animation must hold still. `verify-reduced-motion.mjs` checks this.