# Theme Shop review

## 28 December 2026

The frontend changes are based on `19af2b9`. The shop now uses the same illustrations as Home, Play, quiz setup and the compact page headers. Players can preview any listed theme before spending coins. The player guide covers [access and controls](../APP_DOCUMENTATION.md#theme-shop).

| Theme | Illustration and motion |
| --- | --- |
| Classic | The original schoolyard, moving clouds and Ghanaian flag |
| Mono | Silver peaks, moving mist and a shooting star |
| Ocean | Reef fish, coral and rising bubbles |
| Sunset | Palms, gliding birds and reflections on the water |
| Royal | Palace towers, fluttering flags and twinkling stars |
| Neon | A glowing skyline, floating planet and pulsing grid |

The server still controls account eligibility, prices, the wallet, ownership and the equipped theme. A preview changes only the dialog. After either purchase or equip, the same guarded account refresh used for Profile supplies the result. If that refresh fails, the retry reads account state without repeating the purchase. The changes require no new assets from a network service, package installation, server configuration or data migration.

## Local verification

Run these commands from `frontend/` with Chromium available to Playwright.

| Command | Result |
| --- | --- |
| `VITE_API_URL='' npm run build` | Passed with the Vite chunk size advisory |
| `node --test tests/*.test.js` | 152 passed |
| `node tests/run-gameplay-browser.mjs` | 12 gameplay audits and 19 UI tests passed |
| `node tests/auth-offline.mjs` | 7 account and connectivity tests passed |

The first offline menu run interrupted Vite's lazy mascot import. That scenario now waits for both renderers before it goes offline. The new shop tests cover free previews, keyboard controls, focus and scroll restoration, reduced motion, insufficient funds, Classic restoration, purchase refresh failure, equip failure and retry, reload, light mode and logout.

The production build ran locally with fixture accounts. The browser review covered 17 phone views at 320 px and three desktop views at 1280 px. The review found no horizontal page overflow or uncaught page errors. Each scene also appeared on Home in light and dark modes. A simulated purchase rejection kept the existing balance and selection. These tests used no live account or currency.

## Review before release

1. Open Home on a test account with rewards. Use **Theme Shop** and preview a theme that costs more than the balance. Check the shortfall and the disabled purchase button.
2. Browse by keyboard, close the preview with Escape and check that the original theme and balance remain. Repeat with reduced motion.
3. Buy an affordable theme on a disposable test account. Check the reduced balance and separate **Equip** action. Equip the theme, toggle light mode and complete a quiz. Verify that the correct and incorrect feedback colours remain distinct.
4. Return to Classic and sign out. Verify the next guest sees the schoolyard and no shop.

Device testing in an Android WebView and a live release remain separate from this frontend review.
