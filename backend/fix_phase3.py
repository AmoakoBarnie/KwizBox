#!/usr/bin/env python3
"""Phase 3 fix: correctness + topic realignment + status"""


def run(conn):
    print("=" * 60)
    print("PHASE 3 — Correctness + Topic Realignment")
    print("=" * 60)

    # A. Move Area/Perimeter Math questions from Number Operations → Measurement
    moved = []
    for row in conn.execute(
        "SELECT id, question, topic FROM questions WHERE subject='Mathematics' "
        "AND class_level IN ('B4','B5','B6') AND topic='Number Operations' ORDER BY id"
    ):
        q = row['question']
        if any(k in q.lower() for k in ['area','perimeter','square unit','surface area','length and breadth']):
            moved.append(row['id'])
            conn.execute(
                "UPDATE questions SET topic='Measurement', sub_topic='Area and Perimeter' WHERE id=?",
                (row['id'],))

    if moved:
        print(f"\n[A] Moved {len(moved)} Area/Perimeter questions from Number Operations → Measurement:")
        for i in moved:
            r = conn.execute("SELECT class_level, question FROM questions WHERE id=?", (i,)).fetchone()
            print(f"   id={i} [{r['class_level']}] {r['question'][:75]}...")
    else:
        print("\n[A] No Area/Perimeter questions in Number Operations.")

    # B. Move classification Qs to Understanding the Environment (Science)
    moved2 = []
    for row in conn.execute(
        "SELECT id, question, topic FROM questions WHERE subject='Science' AND topic != 'Understanding the Environment' "
        "AND topic != 'GENERAL' ORDER BY id"
    ):
        q = row['question'].lower()
        if any(p in q for p in [
            'which is not a plant', 'which is not an animal',
            'which of these is not a plant', 'which of these is not an animal',
            'which of these is not an insect', 'which of these is not a bird'
        ]):
            moved2.append(row['id'])
            conn.execute(
                "UPDATE questions SET topic='Understanding the Environment', sub_topic='Classification' WHERE id=?",
                (row['id'],))

    if moved2:
        print(f"\n[B] Moved {len(moved2)} classification questions to Understanding the Environment:")
        for i in moved2:
            r = conn.execute("SELECT class_level, question FROM questions WHERE id=?", (i,)).fetchone()
            print(f"   id={i} [{r['class_level']}] {r['question'][:75]}...")
    else:
        print("\n[B] No misclassification questions in wrong topics.")

    # Only apply historical corrections to matching content, never by numeric ID alone.
    conn.execute(
        "UPDATE questions SET explanation=? WHERE id=571 AND subject='Mathematics' "
        "AND lower(question) LIKE '%area%' AND lower(question) LIKE '%square%'",
        ("Area is the measure of space inside a flat surface. For a square, area = side × side "
         "(length × breadth). Area is measured in square units like cm² or m².",))
    conn.execute("UPDATE questions SET answer_index=1 WHERE id=843 AND subject='Computing' AND option_b='Printer'")
    conn.execute("UPDATE questions SET answer_index=2 WHERE id=1245 AND subject='Mathematics' AND option_c='18,943'")

    # F. Final status
    print("\n" + "=" * 60)
    print("FINAL STATUS")
    print("=" * 60)

    print(f"\nSubjects: {[r['subject'] for r in conn.execute('SELECT DISTINCT subject FROM questions')]}")
    total = conn.execute("SELECT COUNT(*) FROM questions WHERE is_active=1").fetchone()[0]
    print(f"Total active: {total}")

    print("\n--- Per subject ---")
    for s, n in conn.execute(
        "SELECT subject, COUNT(*) FROM questions WHERE is_active=1 GROUP BY subject ORDER BY subject"
    ):
        print(f"  {s}: {n}")

    print("\n--- Topics per subject ---")
    for s in ['Computing', 'Mathematics', 'Science']:
        rows = conn.execute(
            "SELECT topic, COUNT(*) FROM questions WHERE subject=? AND is_active=1 GROUP BY topic ORDER BY topic",
            (s,)
        ).fetchall()
        print(f"\n  {s}:")
        for t, n in rows:
            print(f"    [{t}] → {n}")

    # G. Quality checks
    print("\n--- Quality checks ---")
    for label, sql in [
        ("Empty question text", "SELECT COUNT(*) FROM questions WHERE question IS NULL OR TRIM(question)=''"),
        ("Answer index out of range", "SELECT COUNT(*) FROM questions WHERE answer_index NOT BETWEEN 0 AND 3"),
        ("Missing options", "SELECT COUNT(*) FROM questions WHERE coalesce(option_a,'')='' OR coalesce(option_b,'')='' OR coalesce(option_c,'')='' OR coalesce(option_d,'')=''"),
        ("B-code in questions", "SELECT COUNT(*) FROM questions WHERE question LIKE 'B%%.%'"),
        ("CC tags in questions", "SELECT COUNT(*) FROM questions WHERE question LIKE '%%Communication and Collaboration%%' OR question LIKE '%%Creativity and Innovation%%'"),
        ("General topic stray", "SELECT COUNT(*) FROM questions WHERE topic='GENERAL' AND subject!='Science'"),
    ]:
        n = conn.execute(sql).fetchone()[0]
        print(f"{label}: {n}")


if __name__ == "__main__":
    if __package__:
        from .tool_db import run_tool
    else:
        from tool_db import run_tool
    run_tool(run, write=True)
