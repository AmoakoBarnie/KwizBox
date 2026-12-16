# Coding standards

<<<<<<< HEAD
Part of `docs/04-development/`. How code is written here. These rules come from the codebase's actual conventions, checked on 2026-11-10. Follow the code's grain rather than fighting it.

## General

- Keep changes small and focused. One logical change per commit, and inspect the staged diff before committing.
- Do not mix drive-by refactors into feature commits. Put them in a separate `refactor:` commit.
- Comments explain why, and code explains what. The house style already does this well, as the section markers in `models.py` show.
=======
Part of `docs/04-development/`. How code is written here. This comes from the
conventions already in the codebase, verified on 2026-11-10. Follow the grain of
the code rather than fighting it.

## General

Keep changes small and focused. One logical change belongs in one commit, and you
should inspect the staged diff before committing. Do not mix drive-by refactors
into a feature commit; give those their own `refactor:` commit.

Comments explain why, and the code explains what. The house style already does
this well, as you can see from the section markers in `models.py`.
>>>>>>> docs/human-voice-b

## Python (backend)

- Modules live in `backend/src/`, and routers live in `backend/src/routes/`.
<<<<<<< HEAD
- Pydantic schemas validate every input and output (`schemas.py` and `schemas_admin.py`). Never trust a raw request body.
- Use SQLAlchemy 2.0 style. New columns must go through the idempotent `ALTER TABLE` pattern in `database.py`, because SQLite `create_all()` will not alter existing tables. This is a recorded pitfall.
- Keep secrets and configuration in `config.py` using pydantic-settings from the environment. Never hardcode them, and never default `JWT_SECRET`.
- Respect the pin discipline when changing dependencies, especially `bcrypt==4.0.1`, and update `DEPENDENCY_REGISTER.md`.
- Add a module-level docstring that describes the module's purpose, matching the existing style.

## JavaScript and React (frontend)

- Pages go in `src/pages/`, components in `src/components/`, and shared logic in top-level `src/` modules such as `api.js`, `auth.jsx`, `badges.js`, `subjects.js`, and `sound.js`.
- Use function components and hooks only. The codebase is entirely function components.
- Send API calls through `src/api.js`. Do not call `fetch` directly inside components.
- Animate with framer-motion. Every JavaScript-driven animation ships a `prefers-reduced-motion` guard.
- For 3D, mascot clip names are a contract: `idle`, `celebrate`, `encourage`, `walk`, and `blink`. Renaming a clip is a breaking change and requires an update to `models/README.md`.
- Add styles to the design system in `styles.css` tokens. Do not introduce inline hex values that duplicate existing tokens.
- Question images are SVGs under `backend/static/questions/`, served at `/media/questions/`.

## Tests

- For new backend behavior, extend `backend/tests/` with pytest.
- For new frontend behavior, add a `.mjs` script in `frontend/tests/` that follows the existing script style and runs with plain Node.
- A change is not done until its check runs green and is recorded in `docs/05-testing/TEST_RESULTS.md`.

## Commits

Use Conventional Commits. Examples from history:
=======
- Pydantic schemas validate every input and output (`schemas.py` and
  `schemas_admin.py`). Never trust a raw request body.
- Use SQLAlchemy 2.0 style. New columns must go through the idempotent `ALTER
  TABLE` pattern in `database.py`. SQLite `create_all()` will not alter existing
  tables, which is a recorded pitfall.
- Secrets and config come only from `config.py` (pydantic-settings) out of the
  environment. Never hardcode them, and never default `JWT_SECRET`.
- Dependency changes have to respect the pin discipline, especially `bcrypt==4.0.1`,
  and they have to update `DEPENDENCY_REGISTER.md`.
- Put a docstring at the top of each module describing its purpose, following the
  existing style.

## JavaScript and React (frontend)

- Pages go in `src/pages/`, components in `src/components/`, and shared logic in
  top-level modules under `src/` (`api.js`, `auth.jsx`, `badges.js`, `subjects.js`,
  `sound.js`).
- Function components and hooks only. The codebase is 100% function components.
- API calls go through `src/api.js`. Components do no ad-hoc `fetch`.
- Animation uses framer-motion, and every JS-driven animation ships a
  `prefers-reduced-motion` guard.
- For 3D, mascot clip names are a contract (`idle`, `celebrate`, `encourage`,
  `walk`, `blink`). Renaming a clip is a breaking change that requires an update
  to `models/README.md`.
- Style additions go into the design system in `styles.css` tokens. Do not add
  inline hex values that duplicate existing tokens.
- Question images are SVGs under `backend/static/questions/`, served at
  `/media/questions/`.

## Tests

- For new backend behaviour, extend `backend/tests/` with pytest.
- For new frontend behaviour, add a `.mjs` script in `frontend/tests/` that follows
  the existing script style and runs with plain Node.
- A change is not done until its check runs green and the result is recorded in
  `docs/05-testing/TEST_RESULTS.md`.

## Commits

Use Conventional Commits. These are examples from the project history:
>>>>>>> docs/human-voice-b

```
feat: capture age and sex at sign-up and guest creation
fix(mascots): make the hero mascots actually walk, turn, and face their direction
docs: correct the policy pages to match what the app actually does
chore: prepare publish-ready policy, Android signing scaffold, and gitignore cleanup
```

## Definition of done for a change

1. The code follows the standards above.
<<<<<<< HEAD
2. The relevant tests run, pass, and are recorded.
3. Docs are updated: CHANGELOG plus the affected `docs/` pages, and an ADR if the change is architectural.
=======
2. The relevant tests run, stay green, and are recorded.
3. Docs are updated: CHANGELOG plus the affected `docs/` pages, and an ADR if the
   change is architectural.
>>>>>>> docs/human-voice-b
4. `PROJECT_STATUS.md` reflects the new state.
5. The commit contains no secrets, no `trivia.db`, and no build output.