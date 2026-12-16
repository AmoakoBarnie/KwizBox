# Phase 13: performance benchmarks, Python vs Rust

Part of `docs/04-development/`. Same seed, temporary SQLite databases, localhost,
and 60 warmed-then-measured requests per endpoint per server. The Python side runs
`backend/venv` uvicorn. The Rust side runs `backend-rust/target/debug/kwizbox-backend`
on axum. Raw numbers are in `docs/04-development/benchmarks/latest.json`.

## Results (median / p95 ms, requests/sec)

| Endpoint | Python | Rust | Rust vs Python |
|---|---|---|---|
| `GET /health` | 0.884 / 1.220 (1076 rps) | 0.591 / 0.722 (1663 rps) | ~1.5× faster |
| `GET /curriculum/topics` | 1.628 / 2.274 (574 rps) | 0.911 / 1.485 (1019 rps) | ~1.8× faster |
| `GET /admin/settings` | 2.217 / 2.974 (425 rps) | 1.607 / 1.925 (615 rps) | ~1.4× faster |
| `POST /quiz/pack` | 2.691 / 3.595 (356 rps) | 1.446 / 1.998 (648 rps) | ~1.9× faster |

## Reading the numbers

The Rust server is consistently about 1.4 to 1.9 times faster on these local,
single-request benchmarks. The gap is widest on `quiz/pack`, which does the most
JSON and database work.

These are microbenchmarks on localhost, not production. There is no network
latency, no concurrent clients, no cold start, and SQLite runs on a temporary
file. They show the rewrite's baseline, not a capacity claim.

`/health` is dominated by the client and HTTP stack on both sides, so the gap is
smaller there, which is what you would expect.

Cold start and steady-state behaviour under concurrency still need a real load
test with `wrk` or `hey` before anyone claims a production number. The migration's
correctness is covered by the 13/13 differential, not by this benchmark.

## Reproduce

```bash
python3 backend-rust/tests/differential/benchmark.py   # BENCH_N=N to change volume
```

Results are written to `docs/04-development/benchmarks/latest.json`.