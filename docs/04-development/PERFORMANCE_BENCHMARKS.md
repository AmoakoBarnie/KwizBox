# Phase 13 — Performance benchmarks: Python vs Rust

> Method: same seed, temp SQLite DBs, localhost, 60 warmed-then-measured
> requests per endpoint per server, `backend/venv` uvicorn (Python) vs the
> `backend-rust/target/debug/kwizbox-backend` (axum). Raw numbers:
> `docs/04-development/benchmarks/latest.json`.

## Results (median / p95 ms, requests/sec)

| Endpoint | Python | Rust | Rust vs Python |
|---|---|---|---|
| `GET /health` | 0.884 / 1.220 (1076 rps) | 0.591 / 0.722 (1663 rps) | ~1.5× faster |
| `GET /curriculum/topics` | 1.628 / 2.274 (574 rps) | 0.911 / 1.485 (1019 rps) | ~1.8× faster |
| `GET /admin/settings` | 2.217 / 2.974 (425 rps) | 1.607 / 1.925 (615 rps) | ~1.4× faster |
| `POST /quiz/pack` | 2.691 / 3.595 (356 rps) | 1.446 / 1.998 (648 rps) | ~1.9× faster |

## Reading the numbers

- The Rust server is consistently ~1.4–1.9× faster on these local,
  single-request benchmarks; the gap is widest on `quiz/pack` (the endpoint
  with the most JSON/DB work).
- These are **microbenchmarks on localhost**, not production: no network
  latency, no concurrent clients, no cold start, and SQLite on a temp file.
  They are evidence of the rewrite's baseline, not a capacity claim.
- `/health` is dominated by the client/HTTP stack in both; the difference is
  smaller there, as expected.
- Cold-start and steady-state behaviour under concurrency still need a proper
  load test (`wrk`/`hey`) before any production claim; the migration's
  correctness is covered by the 13/13 differential, not this benchmark.

## Reproduce

```bash
python3 backend-rust/tests/differential/benchmark.py   # BENCH_N=N to change volume
```

Results are written to `docs/04-development/benchmarks/latest.json`.
