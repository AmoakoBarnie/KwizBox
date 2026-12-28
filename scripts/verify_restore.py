"""Rehearse a standalone KwizBox snapshot locally. Print aggregate counts only."""

import argparse
from contextlib import closing
import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CATALOGUE = ROOT / "backend-rust" / "src"


def checksum(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check_source(path, expected):
    if not path.is_file() or path.stat().st_size == 0:
        raise ValueError("a nonempty snapshot is required")
    if any(Path(str(path) + suffix).exists() for suffix in ("-wal", "-shm", "-journal")):
        raise ValueError("use a closed, standalone backup, never a live database")
    if checksum(path) != expected.lower():
        raise ValueError("snapshot SHA-256 mismatch")


def verify(db):
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("integrity check failed")
    if db.execute("PRAGMA foreign_key_check").fetchone():
        raise ValueError("foreign key check failed")
    return db.execute(
        "SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name"
    ).fetchall()


def required_schema(db):
    # A faithfully copied but incomplete backup must not count as recoverable.
    with closing(sqlite3.connect(":memory:")) as model:
        for migration in sorted((CATALOGUE.parent / "migrations").glob("*.sql")):
            model.executescript(migration.read_text())
        physical = "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        tables = set(model.execute(physical))
        if not tables or not tables.issubset(db.execute(physical)):
            raise ValueError("missing required KwizBox tables or migrations")
        for (name,) in tables:
            query = "SELECT name FROM pragma_table_info(?)"
            required = set(model.execute(query, (name,)))
            if not required.issubset(db.execute(query, (name,))):
                raise ValueError("missing required KwizBox table or column")


def compare(source, restored):
    schema = verify(source)
    if schema != verify(restored):
        raise ValueError("schema differs from the snapshot")
    tables = [name for kind, name, *_ in schema if kind == "table"]
    required_schema(source)
    for name in tables:
        quoted = '"' + name.replace('"', '""') + '"'
        # Compare actual rows including duplicates. Page layout can change on restore.
        rows = f"SELECT * FROM {quoted} ORDER BY rowid"
        left, right = source.execute(rows), restored.execute(rows)
        while batch := left.fetchmany(256):
            if batch != right.fetchmany(256):
                raise ValueError("restored rows differ")
        if right.fetchone() is not None:
            raise ValueError("unexpected rows in restore")
    return len(tables)


def inventory(db):
    # These TEMP views are the same reviewed, active and curriculum joins as Rust.
    for stem in ("reviewed_questions", "learner_questions", "practice_paths", "practice_questions"):
        sql = (CATALOGUE / (stem + ".sql")).read_text()
        data = {"reviewed_questions": "reviewed_questions", "practice_paths": "reviewed_curriculum"}.get(stem)
        args = ((CATALOGUE / (data + ".json")).read_text(),) if data else ()
        db.execute(sql, args)
        if stem == "reviewed_questions":
            db.execute("CREATE UNIQUE INDEX reviewed_id ON reviewed_questions(id)")
        elif stem == "practice_paths":
            db.execute("CREATE UNIQUE INDEX practice_id ON practice_paths(id)")
    counts = {
        "stored": "questions",
        "active": "questions WHERE is_active = 1",
        "reviewed_in_checkout": "reviewed_questions",
        "active_reviewed": "learner_questions",
        "practice_mapped": "practice_questions",
    }
    return {key: db.execute("SELECT count(*) FROM " + view).fetchone()[0]
            for key, view in counts.items()}


def rehearse(path, expected):
    path = path.resolve(strict=True)
    check_source(path, expected)
    # The operator supplies a completed snapshot, never the mounted live file.
    with tempfile.TemporaryDirectory(prefix="kwizbox-restore-") as folder:
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)) as source, \
             closing(sqlite3.connect(Path(folder) / "restored.sqlite")) as restored:
            source.backup(restored)
            tables = compare(source, restored)
            report = inventory(restored)
    check_source(path, expected)
    return {"tables_compared": tables, **report}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--sha256", required=True, help="Digest recorded at backup time")
    args = parser.parse_args()
    try:
        report = rehearse(args.snapshot, args.sha256)
    except (OSError, ValueError, sqlite3.Error) as exc:
        # No row values, account identifiers or learner data in error output.
        parser.error(str(exc) if isinstance(exc, ValueError) else "snapshot verification failed")
    print(json.dumps(report, sort_keys=True))


if __name__ == "__main__":
    main()
