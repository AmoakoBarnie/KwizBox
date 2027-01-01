"""Shared boundary for legacy question tools. Only closed, disposable copies belong here."""
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import sys
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
REJECT = "Set KWIZBOX_TOOL_DB to a closed, standalone SQLite copy outside the checkout and service data directory."


def working_copy():
    raw = os.environ.get("KWIZBOX_TOOL_DB", "")
    try:
        path = Path(raw).expanduser()
        if not path.is_absolute() or path.resolve(strict=True) != path:
            raise SystemExit(REJECT)
        if not path.is_file() or path.stat().st_nlink != 1 or ROOT in path.parents or Path("/data") in path.parents:
            raise SystemExit(REJECT)
        # Reject a hot database or unexpected journal links. Never recover a live journal.
        if any(os.path.lexists(str(path) + suffix) for suffix in ("-wal", "-shm", "-journal")):
            raise SystemExit(REJECT)
        url = os.environ.get("DATABASE_URL", "").strip()
        if url.lower().startswith(("sqlite", "file:")):
            # SQLAlchemy supports nested file: URIs as well as sqlite:/// paths.
            # Strip query options before decoding so a literal %3F stays in the filename.
            name = url.partition(":")[2].partition("?")[0]
            for raw_name in {name, name.removeprefix("///")}:
                candidate = unquote(raw_name)
                if candidate.lower().startswith("file:"):
                    candidate = unquote(candidate[5:])
                if Path(candidate).expanduser().resolve() == path or Path(raw_name.removeprefix("file:")).expanduser().resolve() == path:
                    raise SystemExit(REJECT)
        return path
    except (OSError, RuntimeError, ValueError):
        raise SystemExit(REJECT) from None


def run_tool(action, *, write=False):
    """Validate before opening, run once, then commit or roll back the entire operation."""
    if write and sys.argv[1:] != ["--apply"]:
        raise SystemExit("This tool writes to KWIZBOX_TOOL_DB. Pass --apply only for a disposable working copy.")
    if not write and sys.argv[1:]:
        raise SystemExit("This is a read-only tool. No arguments are accepted.")
    path = working_copy()
    mode = "rw" if write else "ro&immutable=1"
    try:
        with closing(sqlite3.connect(path.as_uri() + "?mode=" + mode, uri=True, timeout=0)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("PRAGMA foreign_keys=ON")
            if not write:
                db.execute("PRAGMA query_only=ON")
            with db:
                db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                table = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='questions'").fetchone()
                columns = {row["name"] for row in db.execute("PRAGMA table_info(questions)")}
                if not table or not {"id", "question", "subject", "is_active"} <= columns:
                    raise SystemExit("Expected a compatible questions table in KWIZBOX_TOOL_DB.")
                return action(db)
    except sqlite3.Error:
        raise SystemExit("SQLite operation failed. Check the working copy, schema and constraints.") from None
