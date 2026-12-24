# School levels and duel results | 24 December 2026

The release combines the [duel results update](RELEASE_2026-12-24_DUEL_RESULTS.md)
from PR #77 with class selection. One frontend image update covers both.
The Rust server, question bank and original compressed web models are unchanged.

- Prepared image `registry.fly.io/kwizbox-gh@sha256:aebd2be709bc91bb2b3a7040c6fbd874ec034d568eca811f73674880f08f22be`
- Previous image `registry.fly.io/kwizbox-gh@sha256:4a6da20febb970fd8d7d1e5f2a5f15f248e8a195e7cf83bbc4c8af28656a9c7b`

Before changing the image, verify the previous digest, instance version
and encrypted volume snapshot. Afterwards check health, asset hashes,
class previews, the results view and the production duel relay. If a
rollback is needed, check for later deployments, restore the previous
image on the same machine and repeat the checks. Keep the current volume.

## Production verification

After both pull requests passed CI, the combined image above went live
on 24 December at 08:44 UTC. The earlier standalone image for PR #77
was skipped. Fly reported a passing health check with the original
volume. Only the image changed in the machine configuration. The
public HTML, service worker, scripts and styles matched the local build.
