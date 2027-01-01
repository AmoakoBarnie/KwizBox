#!/usr/bin/env python3
"""Check the two historical classifications and the repaired topic groups."""


def verify(conn):
    failures = 0
    for key, expected in ((215, "UNDERSTANDING THE ENVIRONMENT"), (542, "GENERAL")):
        row = conn.execute("SELECT topic FROM questions WHERE id=?", (key,)).fetchone()
        if row is None or row["topic"] != expected:
            failures += 1
            print(f"Question {key} absent or misclassified")
    for topic in ("Position and Transformation", "Algebraic Expressions", "Number Operations"):
        condition = ("is_active=1 AND question LIKE 'What is%'" if topic == "Algebraic Expressions"
                     else "(question LIKE '%area%' OR question LIKE '%perimeter%')")
        count = conn.execute(
            "SELECT count(*) FROM questions WHERE subject='Mathematics' AND topic=? AND " + condition, (topic,)
        ).fetchone()[0]
        failures += count
        print(f"{topic} mismatches: {count}")
    if failures:
        raise SystemExit("Historical verification failed.")
    print("Historical topic checks passed.")


if __name__ == "__main__":
    if __package__:
        from .tool_db import run_tool
    else:
        from tool_db import run_tool
    run_tool(verify)
