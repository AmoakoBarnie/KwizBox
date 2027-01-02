#!/usr/bin/env python3
"""Count common answer-option issues without exposing option text."""
import re


def check(conn):
    counts = dict(double=0, single=0, clean=0, empty=0)
    for row in conn.execute("SELECT option_a, option_b, option_c, option_d FROM questions WHERE is_active=1"):
        for value in row:
            text = (value or "").strip()
            if not text:
                counts["empty"] += 1
            elif re.match(r"^[A-D]\.\s+[A-D]\.\s+", text):
                counts["double"] += 1
            elif re.match(r"^[A-D]\.\s+", text):
                counts["single"] += 1
            else:
                counts["clean"] += 1
    for label, count in counts.items():
        print(f"{label}: {count}")


if __name__ == "__main__":
    if __package__:
        from .tool_db import run_tool
    else:
        from tool_db import run_tool
    run_tool(check)
