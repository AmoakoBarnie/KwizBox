# Home and quiz setup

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
