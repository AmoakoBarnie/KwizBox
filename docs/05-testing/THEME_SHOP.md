# Theme Shop review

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
