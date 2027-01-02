# Theme Shop review

## 2027-01-02 | Avatar wardrobe and pose previews

Open My Progress → Avatar from Settings. The six scene previews use the existing illustrations. Changes to the background or pose never equip a theme. My looks saves six avatar fields and one scene ID per slot, scoped to the current learner on the device. It stores no pictures. Sign-out clears that learner’s slots. Settings → Data → Clear Cache clears the device’s slots.

1. Try Heritage and choose Reef. Save on this device, cancel, reload and reopen the saved look. Confirm your account avatar and balance stay unchanged until you choose Save look. The saved account outfit should work with any equipped theme.
2. Change scenes and undo. Check that an earlier clothing edit stays in place. Reset the outfit, undo, then cancel. Check that the wardrobe survives.
3. Try a locked outfit from a saved look. Verify it requires the normal shop flow before wearing. Check a failed account save keeps the preview for retry.
4. Compare Idle, Walk, Nod and Jump with and without WebGL. Pause, resume, then enable reduced motion and check each still frame. Check the controls at 320 px, 390 px and desktop width.
5. Fill all six slots, try to add a seventh and remove one with confirmation. Test unavailable storage, sign-out and switching learners on a shared browser.

## 2027-01-01 | Theme previews and avatar editing

The shop and wardrobe share the outfit view. Tap a shirt to open it directly. The preview can show the other light or dark palette while the surrounding app keeps its original mode. The illustrations now include school pennants, moon detail, reef ripples, a sailboat, carpet trim and a constellation.

1. Preview each theme in light and dark mode. Step between themes with the arrow keys. Close with Escape and check focus returns to the button that opened the preview. Check the account theme, device preference and balance.
2. Open Avatar. Drag horizontally, use the turn buttons and zoom. Confirm vertical gestures still scroll. Try the lower clothing rows at 320 px and the two-column layout on a wide screen.
3. Select **Try a look**, change two categories, undo and redo, then try a locked uniform. Open its preview and return. Confirm the pending choices remain and **Cancel** restores the original model without a write.
4. Save a combined look. Retry a failed save, undo once to restore the previous look, then redo. Check ordinary single-item saves still work and a failed single save leaves the earlier undo point intact.
5. On a disposable account, buy one theme from a locked outfit preview. Check the debit once, wear the outfit and reload. Check the other five choices survive and the scene remains independent.

See [test results](TEST_RESULTS.md) for local evidence. Physical Android and iOS devices remain to be checked.

## Illustrated progress and badge details · 29 December 2026

The follow-up to `c118424` adds theme artwork to the three score cards, an emblem on the level bar and a stage behind the existing 3D avatar. Badge details use the user's current theme. The existing achievement list decides whether to show the medal or a lock.

1. Open My Progress. Compare the score cards and the level bar with the saved progress. Switch to Avatar and check that the stage sits behind the selected model.
2. Open Rewards or Badges. Select an earned medal with Enter. Check the name and celebration, then press Escape and check that the same badge has focus.
3. Open a locked badge. Check the goal and the absence of confetti. Use **Back to badges** to return. Repeat with reduced motion, including an earned badge.

From `frontend/`, `VITE_API_URL='' npm run build` passed with the Vite chunk size advisory. `node --test tests/*.test.js` passed 152 tests, `node tests/run-gameplay-browser.mjs` passed 12 gameplay audits and 24 UI tests, and `node tests/auth-offline.mjs` passed 7 checks. The medal test verified keyboard focus, reduced motion, theme selection, unchanged balance and no account writes.

Local Chromium checks covered the four sections across six themes, two modes and three widths (320, 390 and 1280 px). All 144 layout checks passed. Earned and locked details opened in each theme using test accounts. Physical device testing remains separate.

## My Progress navigation · 29 December 2026

The follow-up to the theme merge at `d6cde73` moves the catalogue into **My Progress → Shop**. The Home shortcut opens the same section at `/profile#theme-shop`. Settings opens `/profile#avatar`. Profiles without a catalogue fall back to Overview even if an old bookmark points to the shop. The account response still determines ownership and balance.

The production build passed locally with the Vite chunk size advisory. From `frontend/`, `node --test tests/*.test.js` passed 152 tests, `node tests/run-gameplay-browser.mjs` passed 12 gameplay audits and 23 UI tests, and `node tests/auth-offline.mjs` passed 7 checks.

In Chromium, all four sections fit at 320, 390 and 1280 CSS pixels across the six themes in both modes. The first pass found insufficient space beside the Settings gear. After reserving space, all 144 combinations passed the layout checks. The sample account at 390 px showed total points 316 px from the top, down from 2187 px.

1. Open Overview and check total points, accuracy, day streak, level, activity and personal records. Expand a subject with the keyboard to see its topics.
2. Open Rewards and check mission counts, earned badges first, **Show all** and **Show fewer**. Check that section navigation stays reachable while scrolling a long collection.
3. Follow **Edit my avatar** from Settings, change the mascot and check that other saved fields survive. Reload the section.
4. Open the shop from Home and from Profile. Preview a locked theme, close it and confirm keyboard focus returns to its card. Check the account balance in the profile header and preview.
5. With a guest session, confirm that a direct shop link falls back to Overview, the guest notice remains visible and the catalogue is absent.

Local checks used fixtures. Real device testing and deployment remain separate.

## 29 December 2026

The draft incorporates main through `6715f10`, including the guest progress notice. The equipped theme now sets the page emblem, frame colours, panel shapes, play tiles, answer keys, progress marker and trophy. The shop uses the same illustrations as Home, Play, quiz setup and the compact page headers. The player guide covers [access and controls](../APP_DOCUMENTATION.md#theme-shop).

| Theme | Illustration and motion | Perfect score effect |
| --- | --- | --- |
| Classic | The original schoolyard, moving clouds and Ghanaian flag | Stars |
| Mono | Silver peaks, moving mist and a shooting star | Snowflakes |
| Ocean | Reef fish, coral and rising bubbles | Bubbles |
| Sunset | Palms, gliding birds and reflections on the water | Petals |
| Royal | Palace towers, fluttering flags and twinkling stars | Jewels |
| Neon | A glowing skyline, floating planet and pulsing grid | Lightning bolts |

Open any listed theme and switch between Scene, Quiz and Victory. Answer the sample question incorrectly, then correctly. These views run entirely in the dialog. They do not start a quiz, award points, buy a theme or change the equipped theme. Reduced motion skips the celebration.

The server still controls account eligibility, prices, the wallet, ownership and the equipped theme. A preview changes only the dialog. After either purchase or equip, the same guarded account refresh used for Profile supplies the result. If that refresh fails, the retry reads account state without repeating the purchase. The changes require no new assets from a network service, package installation, server configuration or data migration.

## Local verification

Run these commands from `frontend/` with Chromium available to Playwright.

| Command | Result |
| --- | --- |
| `VITE_API_URL='' npm run build` | Passed with the Vite chunk size advisory |
| `node --test tests/*.test.js` | 152 passed |
| `node tests/run-gameplay-browser.mjs` | 12 gameplay audits and 21 UI tests passed |
| `node tests/auth-offline.mjs` | 7 account and connectivity tests passed |

The first offline menu run interrupted Vite's lazy mascot import. That scenario now waits for both renderers before it goes offline. The new shop tests cover free previews, keyboard controls, focus and scroll restoration, reduced motion, insufficient funds, Classic restoration, purchase refresh failure, equip failure and retry, reload, light mode and logout.

The local Chromium review covered six themes across 18 phone views at 320 px and three desktop views at 1280 px, including the legacy route. The first pass found that Play modes overlapped the emblem on narrow screens. The revised button spacing and shorter ornament cleared all 126 combinations with no detected control overlap, horizontal page overflow or uncaught page errors. Home also showed each scene in light and dark modes. A simulated purchase rejection kept the existing balance and selection. The browser tests verified different progress fills and celebration animations for all six previews and no POST requests while previewing. These tests used no live account or currency.

## Review before release

1. Open Home on a test account with rewards. Use **Theme Shop** and preview a theme that costs more than the balance. Check the shortfall and the disabled purchase button.
2. Browse by keyboard, close the preview with Escape and check that the original theme and balance remain. Repeat with reduced motion.
3. Buy an affordable theme on a disposable test account. Check the reduced balance and separate **Equip** action. Equip the theme, toggle light mode and complete a quiz. Verify that the correct and incorrect feedback colours remain distinct.
4. Return to Classic and sign out. Verify the next guest sees the schoolyard and no shop.

Device testing in an Android WebView and a live release remain separate from this frontend review.
