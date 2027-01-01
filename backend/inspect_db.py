#!/usr/bin/env python3
"""Inspect selected question records in a private working copy."""


def inspect(conn):
    print("Question columns")
    for col in conn.execute("PRAGMA table_info(questions)"):
        print(f"{col['name']} ({col['type']})")
    for key in (571, 843, 1245, 215):
        row = conn.execute(
            "SELECT question, option_a, option_b, option_c, option_d, answer_index, "
            "explanation, topic, sub_topic FROM questions WHERE id=?", (key,)
        ).fetchone()
        if row is None:
            print(f"Question {key} absent")
            continue
        print(f"Question {key}")
        for column in row.keys():
            print(f"{column}: {row[column]}")
    for row in conn.execute(
        "SELECT id, question, topic FROM questions WHERE subject='Mathematics' "
        "AND (topic='Measurement' OR (class_level IN ('B4','B5','B6') AND topic='Number Operations'))"
    ):
        if row["topic"] == "Measurement" or any(
            word in row["question"].lower() for word in ("area", "perimeter", "square unit", "length and breadth")
        ):
            print(f"{row['id']} [{row['topic']}] {row['question'][:80]}")


if __name__ == "__main__":
    if __package__:
        from .tool_db import run_tool
    else:
        from tool_db import run_tool
    run_tool(inspect)
