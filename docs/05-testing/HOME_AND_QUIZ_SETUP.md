# Campus design across KwizBox

## Full app review on 28 December 2026

The follow-up integrates the English listening work from `d1fb5e2` and extends the design to Live Duel, questions, results, rankings, learning, accounts, admin and policies. Reuse the saved theme on Results and skip the confetti when reduced motion is enabled. This is a frontend change for draft review. No deployment or changes to scoring or policy text.

### Local checks

From `frontend`, `VITE_API_URL='' npm run build` passed with Vite’s chunk size advisory. The following checks passed.

- `node --test tests/*.test.js` ran 152 unit tests.
- `node tests/run-gameplay-browser.mjs` ran 12 gameplay audits and 17 UI checks. These include the 320 px layout, day theme after finishing a quiz, desktop results, reduced motion, question progress and staff table scrolling.
- `node tests/auth-offline.mjs` ran seven offline session scenarios.

In BS5 English Free Play, switching from reading to listening preserved the transcript choice and displayed an untimed player. A separate 320 px preview check played and paused the first bundled recording, switched to 0.75× speed and matched the displayed transcript to the clip.

The first pass hid earned points under reduced motion. The stationary points label restored that feedback. Light mode inspection also caught pale text on the learning plan. Its heading now follows the page text colour.

Chromium used local fixtures. Inspected phone and desktop layouts and exercised all nine admin sections, all four learning views, four settings tabs, both duel forms, all five ranking scopes and the share dialog at 320 px. The three policy bodies are identical to the previous commit. Physical iOS and Android checks remain open.

### Review steps

1. Choose light mode and answer a question. Check the progress, points, results and answer review. Repeat with reduced motion.
2. Try Live Duel and switch between creating and joining. Open Leaderboard and change its scope.
3. Visit My Learning, Profile and Settings. Verify the selected mascot, class controls, badges and policy links.
4. Check the staff dashboard with a local staff fixture. Scroll the Users table horizontally on a phone.

## Initial scope for Home and quiz setup

## Draft review on 28 December 2026

The schoolyard on Home follows the current theme. The walking mascots give a burst of stars when they wave. The four play modes have illustrated buttons, short descriptions and offline availability. The class picker shows all nine classes in three rows.

This frontend change is based on `202b0a9`. The quiz rules, question catalogue and backend are unchanged. The branch awaits review and physical phone checks.

## Local verification

Ran these commands in `frontend`. Browser suites used Playwright with a local Chromium executable and fixture responses.

- `npm run build` passed with Vite’s chunk size advisory.
- `node --test tests/*.test.js` passed 147 of 147.
- `node tests/run-gameplay-browser.mjs` passed 12 gameplay audits and 14 UI checks. An earlier mobile run caught insufficient clearance between the tilted title and the top controls. After increasing the gap, both themes passed. New cases cover the desktop layout, independent greetings, changing reduced motion at runtime, offline buttons, keyboard focus and the 320 px class grid.
- `node tests/auth-offline.mjs` passed all seven session and reconnect scenarios.

Inspected the production build at widths of 320, 360, 390, 768 and 1,366 CSS pixels. Physical iOS and Android checks and a live backend run were outside this local pass.

## Review steps

1. Switch themes on Home and tap each walker. Turn on reduced motion and confirm the scene stays still.
2. Open Free Play, choose a class and subject, then return to the play modes. With a keyboard, press Escape in an open list and check that focus returns to its button.
3. Disconnect and check that Offline Practice remains available. Reconnect and check all four buttons.
4. On a phone, open sign-up, show the keyboard and rotate the device. Check that the fields and navigation controls remain reachable.
