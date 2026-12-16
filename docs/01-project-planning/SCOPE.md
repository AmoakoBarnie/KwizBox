# SCOPE.md

Part of `docs/01-project-planning/`. What is in and out of scope, and the rule for changing it. This reflects the owner's roadmap (Now, Next, Later, Blocked).

## In scope: current release path (M2–M4)

1. **Public backend deployment** on Fly.io, with a health check on the public URL and the hardened configuration in place.
2. **Android APK rebuild** against the public backend, including debug and release builds and a signed release artifact.
3. **Play Store submission**, with a developer account, listing assets, a privacy policy, and the uploaded build.
4. **Release hardening completion**: finish the REMEDIATION_PLAN and HARDENING_LOG items (P0, P1, and P2), and finalize CORS for the deployed frontend origin.
5. **Maintenance of the existing feature set**: auth, quiz, challenges, leaderboards, admin, and content tooling.

## In scope: standing concerns

- Question bank quality and growth, with reviewed additions only (for example PR #2).
- Security and privacy for a children's app, following OWASP-aligned review stages.
- Documentation and memory upkeep, as established on 2026-11-10.

## Out of scope for now (roadmap "Later", do not start without approval)

- Offline quiz packs beyond the current PWA shell and saved-pack practice, for low-connectivity areas.
- Push notifications: daily reminders and streak alerts.
- Multi-language support: Twi, Ga, and Ewe.
- Analytics dashboards: popular topics, weak areas, and engagement.
- Adaptive difficulty.
- Monetization and payments.

## Scope-change rule

Anything moving between these lists is a decision, not drift. It gets an ADR if it is architectural, a REQUIREMENTS.md update with a new REQ-ID, and owner approval before work starts. Feature requests during a milestone go to the roadmap's "Next" queue, not into the current sprint.