# ADR 022 | Game music and feedback

2026-12-29 · Implemented on the feature branch for review

## Context

KwizBox already had Web Audio cues for quiz answers, awards and a headphone check. The player needs feedback in other modes too, while speech, reading and downloaded practice must still work on a small phone. A wrong answer should sound different from a network failure. The timer counts elapsed time, so a countdown would give learners false information.

## Decision

Keep the existing Web Audio approach. One engine per document owns the context, preferences and active sources. React controls subscribe to the same snapshot. The controller listens for trusted control activations and chooses the music for the route. Each component announces the result it actually received. A button that already produces an outcome can opt out of the generic click with `data-sound="none"`.

| Experience | Music | Feedback examples |
|---|---|---|
| Home, setup, account, progress, shop and results | Main mix | Mascot greeting, choice, opened panel, saved avatar, purchase, equip, badge, mission, sharing and download |
| Free Play, Daily, Perfect Run, revision, My Learning and offline packs | Softer, filtered mix | Start, next, hint, pair or order change, checked answer, combo, streak, completed round |
| Live Duel | Brisk mix | Arrival, connection changes, new messages, sending and official board completion |
| English listening round | Off | Spoken recording and feedback between recordings |
| Administration and policy pages | Off | Basic control feedback |

The original 48-second instrumental was generated with OpenAI Sound for KwizBox. The Ghanaian highlife-inspired arrangement uses guitar, bass, shaker and horn. Ship one 384,812-byte mono MP3 at 32 kHz and 64 kbps. The music layer maintains the playhead across three playback rates, uses a low-pass filter and crossfades transitions. Rewards briefly lower the music. Keeping one decoded recording saves downloads and memory at the cost of pitch shifting with tempo and a shared motif across modes.

The game synthesises 30 short effects from a fundamental and a quieter, faster partial. Cap scheduled effect voices, coalesce rapid taps and remember a bounded set of recent event keys. Give one answer cue per check. Never infer correctness from a tap, an elapsed second, a WebSocket score or a poll. Practice reuses the existing local check. The engine never awards points or submits answers.

## Access, storage and failure modes

- A control gesture unlocks sound. Page load, typing, scrolling and background refresh cannot create an audio context. Hidden pages stop voices. On return, try to resume an existing context, including after a mobile OS interruption.
- Players can mute immediately, set three levels or choose Quiet mode. Quiet mode keeps correct, incorrect and error feedback. The original visual feedback remains available. A listening recording takes priority even in review. A requested headphone test remains independent of game mute.
- Store only validated preferences in `kwizbox_audio_v1` and maintain the older `stem_mute` flag. If browser storage is unavailable, settings work for the session. The controls store no learner identity or quiz response.
- Fetch the public theme from the same origin, with omitted credentials, no redirects and a pinned SHA-256 integrity value. Cache only the successful decoded recording's public response in `kwizbox-game-music-v1`. No changes to the shell allowlist, listening clips, API caching, authentication, CSP or offline scoring. Missing music, blocked storage and unsupported audio leave the game usable.
- To replace the theme, version the filename and cache name, update the integrity value, check the loop boundary and run the sound tests. Keep the optional track outside the startup bundle.

## References and checks

[MDN Web Audio best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices), [MDN audio state and interruptions](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state), [Chrome autoplay](https://developer.chrome.com/blog/web-audio-autoplay) and [W3C audio control](https://www.w3.org/WAI/WCAG22/Understanding/audio-control.html) informed activation, interruption recovery and independent controls.

Run `npm run build`, `node --test tests/*.test.js` and `node tests/run-gameplay-browser.mjs` from `frontend`. The browser audio test samples the actual Web Audio graph and uses isolated quiz fixtures. Run `cargo test --test static_gameplay_audit` from `backend-rust` for the static MP3 response. Device checks should include an iPhone interruption, Android WebView, headphones, and a second duel participant.
