# 3D walking release on 2026-12-14

Fly v14 updated the existing Johannesburg Machine `867653ce026d28`
at 10:12:10 UTC. Health passed. The same volume `vol_vp20l98md2w9mqw4`
remains mounted at `/data`.

[PR #10](https://github.com/AmoakoBarnie/KwizBox/pull/10) merged at
`c2bd0ff9` with a tree identical to tested head `36a2d86e`. The
[release source](https://github.com/AmoakoBarnie/KwizBox/commit/b37e67a71495c5f2295c6304762f60538924aeca)
applies the identical motion, rig and test files to v13. The prior v13
release used PR #9 on the v12 baseline at `949537e4`. The offline startup
change on main remains outside this release.

Built with an empty VITE_API_URL. Verified all nine layers, the 32 files
in the frontend layer and the remote registry digest. The changes are
limited to index.html and three frontend JavaScript bundles. The four
original GLBs, server, schema and scoring are unchanged.

- Live image `registry.fly.io/kwizbox-gh@sha256:c514a8be5bfaf3d2d68ce6668744f73768bd510c868e11e1030f34b576a0f128`.
- Retain `registry.fly.io/kwizbox-gh@sha256:4d9305a27e119afe8fb9c453c8b0d0ecd92518915117e8f6649c3ab72629f360` for v13 rollback. Redeploy that digest with the same fly-rust.toml on the existing Machine. Keep the current volume to preserve subsequent play.
- Fly marked the pre-release snapshot created at 10:08:55 UTC. No live database export or restore rehearsal was performed.
- The 21 public checks included readiness, health, curriculum, five routes, CSP hashes and asset byte comparisons. Both 3D mascots walked on the public homepage. The CLI skipped its direct DNS lookup because the resolver was unavailable. Public HTTPS and browser checks succeeded. Physical device testing remains open.
