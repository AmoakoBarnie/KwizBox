#!/usr/bin/env python3
"""Read-only question checks. This historical filename no longer implies a restart."""

CHECKS = (
    ("Area or perimeter in Number Operations",
     "subject='Mathematics' AND topic='Number Operations' AND (question LIKE '%area%' OR question LIKE '%perimeter%')"),
    ("Area or perimeter in Position and Transformation",
     "subject='Mathematics' AND topic='Position and Transformation' AND (question LIKE '%area%' OR question LIKE '%perimeter%')"),
    ("Simple arithmetic in Algebraic Expressions",
     "subject='Mathematics' AND topic='Algebraic Expressions' AND is_active=1 AND question LIKE 'What is%'"),
    ("Classification outside Understanding the Environment",
     "subject='Science' AND topic!='UNDERSTANDING THE ENVIRONMENT' AND question LIKE '%which of these is not a plant%'"),
    ("Classification outside General",
     "subject='Science' AND topic!='GENERAL' AND question LIKE '%which of these is not a renewable energy source%'"),
)


def verify(conn):
    total = conn.execute("SELECT count(*) FROM questions WHERE is_active=1").fetchone()[0]
    if not total:
        raise SystemExit("No active questions to verify.")
    print(f"Active questions: {total}")
    failed = False
    for label, condition in CHECKS:
        count = conn.execute("SELECT count(*) FROM questions WHERE " + condition).fetchone()[0]
        print(f"{label}: {count}")
        failed |= count != 0
    if failed:
        raise SystemExit("Topic checks failed.")
    print("Topic checks passed. Answer correctness requires separate review.")


if __name__ == "__main__":
    if __package__:
        from .tool_db import run_tool
    else:
        from tool_db import run_tool
    run_tool(verify)
