#!/usr/bin/env python3
"""Remove letter labels on a disposable copy. Never infer a replacement question."""
import re

PREFIX = re.compile(r"^\s*(?:[A-D]\.\s+)+")


def repair(conn):
    changed = 0
    for row in conn.execute("SELECT id, option_a, option_b, option_c, option_d FROM questions WHERE is_active=1"):
        options = tuple(PREFIX.sub("", text) if text else text for text in row[1:])
        if options == row[1:]:
            continue
        if any(old and not new for old, new in zip(row[1:], options)):
            raise SystemExit("An option would become empty. No changes saved.")
        conn.execute("UPDATE questions SET option_a=?, option_b=?, option_c=?, option_d=? WHERE id=?",
                     (*options, row["id"]))
        changed += 1
    review = conn.execute("SELECT count(*) FROM questions WHERE is_active=1 AND question LIKE '%...%'").fetchone()[0]
    print(f"Options repaired on {changed} questions. Stems with ellipses for manual review: {review}.")


if __name__ == "__main__":
    if __package__:
        from .tool_db import run_tool
    else:
        from tool_db import run_tool
    run_tool(repair, write=True)
