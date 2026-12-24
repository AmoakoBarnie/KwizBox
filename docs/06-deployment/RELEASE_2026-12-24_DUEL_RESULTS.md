# Duel results | 24 December 2026

The finish screen and challenge room use the same comparison panel.
An open room refreshes every six seconds while visible. The panel stops
polling when the duel closes, keeps the last saved rows through a network
error and supports manual refresh. The server alone supplies the official
scores. The result and retry actions never post an answer or score.

The 23 December release was verified live with a passing health check
and public assets matching the build. This update replaces only the
frontend layer. The Rust binary and data volume stay unchanged.

- Prepared image `registry.fly.io/kwizbox-gh@sha256:e6e596301cc3f3955acfb7c04710bc685d4825e5c4e3c7c70d87697447db0d34`
- Previous image `registry.fly.io/kwizbox-gh@sha256:4a6da20febb970fd8d7d1e5f2a5f15f248e8a195e7cf83bbc4c8af28656a9c7b`

Confirm the running digest and snapshot before switching images. Verify
health, the public shell, worker, room and WebSocket relay. To roll back,
check for intervening releases first, then restore the previous image on
the same machine and repeat those checks. Keep the current data volume.
