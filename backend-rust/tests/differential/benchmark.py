#!/usr/bin/env python3
"""Phase 13: quick throughput/latency benchmark: Python uvicorn vs Rust axum.

Starts both servers on temp DBs (same seed), then measures N requests per
endpoint. Results are printed and written to docs/04-development/benchmarks/latest.json.
"""
import json, os, shutil, sqlite3, statistics, subprocess, sys, tempfile, time, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).parent))
from run_differential import (  # noqa: E402
    PYTHON_UVICORN, RUST_BIN, SEED_SQL, DEMO_QUESTIONS_SQL, JWT_SECRET,
    CREDENTIALS, python_init, http, login, user_login,
)
N = int(os.environ.get("BENCH_N", "60"))
OUT = ROOT / "docs/04-development/benchmarks/latest.json"
PORTS = {"py": 8098, "rust": 8099}

def wait_health(base, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        try:
            with urllib.request.urlopen(base + "/health", timeout=1) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.2)
    raise RuntimeError(f"server not healthy: {base}")

def bench(base, path, n=N, token=None, method="GET", body=None):
    def one():
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(base + path, data=data, method=method)
        if body is not None:
            req.add_header("Content-Type", "application/json")
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        t0 = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                r.read()
        except urllib.error.HTTPError as e:
            e.read()
        return (time.perf_counter() - t0) * 1000
    # Warmup
    for _ in range(5):
        one()
    samples = [one() for _ in range(n)]
    samples.sort()
    return {"n": n, "median_ms": round(statistics.median(samples), 3),
            "p95_ms": round(samples[int(n * 0.95) - 1], 3),
            "min_ms": round(samples[0], 3),
            "rps": round(n / (sum(samples) / 1000), 1)}

def main():
    work = Path(tempfile.mkdtemp(prefix="kwizbench-"))
    results = {}
    tmp = work
    py_db, rust_db = work / "python.db", work / "rust.db"
    py_db.touch(); rust_db.touch()
    python_init(py_db)
    conn = sqlite3.connect(py_db)
    conn.execute("DELETE FROM questions WHERE id IN (1, 2, 3)")
    conn.commit()
    conn.executescript(SEED_SQL.read_text())
    conn.executescript(DEMO_QUESTIONS_SQL)
    conn.commit(); conn.close()
    rust_env = dict(os.environ, DATABASE_URL=f"sqlite:///{rust_db}", JWT_SECRET=JWT_SECRET, PORT=str(PORTS["rust"]))
    rust_proc = subprocess.Popen([str(RUST_BIN)], env=rust_env, cwd=ROOT / "backend-rust",
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    py_env = dict(os.environ, DATABASE_URL=f"sqlite:///{py_db}", JWT_SECRET=JWT_SECRET,
                  ADMIN_PASSWORD=CREDENTIALS["admins"]["superadmin"])
    py_proc = subprocess.Popen([str(PYTHON_UVICORN), "backend.src.main:app", "--host", "127.0.0.1",
                               "--port", str(PORTS["py"])], env=py_env, cwd=ROOT,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    procs = [py_proc, rust_proc]
    try:
        for _ in range(100):
            try:
                http("http://127.0.0.1:8098/health")
                http("http://127.0.0.1:8099/health")
                break
            except Exception:
                time.sleep(0.1)
        else:
            print("apps did not become ready")
            return 2
        conn = sqlite3.connect(rust_db)
        conn.executescript(SEED_SQL.read_text())
        conn.executescript(DEMO_QUESTIONS_SQL)
        conn.commit(); conn.close()
        py_tok = login("http://127.0.0.1:8098", "superadmin", CREDENTIALS["admins"]["superadmin"])
        rust_tok = login("http://127.0.0.1:8099", "superadmin", CREDENTIALS["admins"]["superadmin"])
        for engine, port, tok in (("py", PORTS["py"], py_tok), ("rust", PORTS["rust"], rust_tok)):
            base = f"http://127.0.0.1:{port}"
            results[engine] = {
                "health": bench(base, "/health"),
                "curriculum_topics": bench(base, "/curriculum/topics"),
                "admin_settings": bench(base, "/admin/settings", token=tok) if tok else bench(base, "/admin/settings"),
                "quiz_pack": bench(base, "/quiz/pack", token=tok if tok else None, method="POST",
                                  body={"class_level": "B4", "subject": "Mathematics", "count": 12}),
            }
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.write_text(json.dumps({"n": N, "results": results}, indent=2))
        print(json.dumps(results, indent=2))
        print(f"\nwrote {OUT}")
        return 0
    finally:
        for p in procs:
            p.terminate()
        for p in procs:
            try: p.wait(timeout=3)
            except Exception: p.kill()
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    sys.exit(main())
