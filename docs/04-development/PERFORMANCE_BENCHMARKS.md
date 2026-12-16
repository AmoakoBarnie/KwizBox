# Phase 13, Performance benchmarks: Python versus Rust

Method: the same seed, temporary SQLite databases, localhost, and 60 warmed-then-measured requests per endpoint per server. The comparison is `backend/venv` running uvicorn (Python) against `backend-rust/target/debug/kwizbox-backend` running Axum. Raw numbers live in `docs/04-development/benchmarks/latest.json`.

## Results (median and p95 in milliseconds, requests per second)

| Endpoint | Python | Rust | Rust versus Python |
|---|---|---|---|
| `GET /health` | 0.884 / 1.220 (1076 rps) | 0.591 / 0.722 (1663 rps) | About 1.5× faster |
| `GET /curriculum/topics` | 1.628 / 2.274 (574 rps) | 0.911 / 1.485 (1019 rps) | About 1.8× faster |
| `GET /admin/settings` | 2.217 / 2.974 (425 rps) | 1.607 / 1.925 (615 rps) | About 1.4× faster |
| `POST /quiz/pack` | 2.691 / 3.595 (356 rps) | 1.446 / 1.998 (648 rps) | About 1.9× faster |

## Reading the numbers

- The Rust server is consistently about 1.4 to 1.9 times faster on these local, single-request benchmarks. The gap is widest on `quiz/pack`, the endpoint with the most JSON and database work.
- These are microbenchmarks on localhost, not production measurements. There is no network latency, no concurrent clients, no cold start, and SQLite runs on a temporary file. They show the rewrite's baseline, not a capacity claim.
- `/health` is dominated by the client and HTTP stack on both sides, so the difference is smaller there, as expected.
- Cold-start and steady-state behavior under concurrency still need a proper load test with `wrk` or `hey` before any production claim. Migration correctness is covered by the 13-of-13 differential test, not by this benchmark.

## Reproduce

```bash
python3 backend-rust/tests/differential/benchmark.py   # set BENCH_N=N to change volume
```

Results are written to `docs/04-development/benchmarks/latest.json`.