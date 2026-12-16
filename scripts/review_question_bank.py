#!/usr/bin/env python3
"""Audit active questions or apply the reviewed correction batch to SQLite."""
from __future__ import annotations

import argparse
from collections import Counter
from contextlib import closing
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import unicodedata

HERE = Path(__file__).resolve().parent
OPTIONS = ("option_a", "option_b", "option_c", "option_d")
EDITABLE = (
    "class_level", "image_url", "topic", "strand", "sub_topic", "difficulty", "question", *OPTIONS, "answer_index",
    "explanation", "question_type", "is_active",
)
EXPORT_COLUMNS = ("id", "subject", *EDITABLE)
CLASSES = {"B4", "B5", "B6", "B7", "B8", "B9", "S1", "S2", "S3"}
DIFFICULTIES = {"Easy", "Medium", "Hard"}
if __package__:
    from .question_math import expected_value, numeric, ratio_problem
else:
    from question_math import expected_value, numeric, ratio_problem


def open_database(path, *, writable=False):
    mode = "rw" if writable else "ro"
    db = sqlite3.connect(f"{path.resolve().as_uri()}?mode={mode}", uri=True)
    db.row_factory = sqlite3.Row
    return db


def options_from(row):
    count = 2 if row.get("question_type") == "true_false" else 4
    if "options" not in row:
        return [row[name] for name in OPTIONS[:count]]
    options = row["options"]
    if isinstance(options, dict):  # Historical bank_export.json format
        return [options.get(name[-1]) for name in OPTIONS[:count]]
    return options


def clean(text):
    # Preserve case. For example, Aa and aa encode different genotypes.
    return " ".join(unicodedata.normalize("NFC", text).split())


def audit(rows):
    """Return flags for manual review. Passing these checks is not a fact check."""
    issues = []
    seen = {}
    active = 0
    for row in rows:
        if not row.get("is_active", True):
            continue
        active += 1
        item = row.get("id", active)
        stem = clean(row.get("question") or "")
        explanation = clean(row.get("explanation") or "")
        qtype = row.get("question_type") or "mcq"
        choices = [clean(value or "") for value in options_from(row)]
        answer = row.get("answer_index")
        flags = []
        if not stem or not explanation:
            flags.append("missing_question_or_explanation")
        if row["class_level"] not in CLASSES:
            flags.append("unsupported_quiz_class")
        if not row.get("subject") or not row.get("topic"):
            flags.append("missing_subject_or_topic")
        if row.get("difficulty") not in DIFFICULTIES:
            flags.append("invalid_difficulty")
        if qtype not in {"mcq", "image_mcq", "true_false"}:
            flags.append("unknown_question_type")
        if len(choices) != (2 if qtype == "true_false" else 4) or not all(choices):
            flags.append("missing_or_extra_choices")
        if len(choices) != len(set(choices)):
            flags.append("duplicate_choice")
        if qtype == "true_false" and {choice.casefold() for choice in choices} != {"true", "false"}:
            flags.append("invalid_true_false_choices")
        if qtype == "image_mcq":
            url = row.get("image_url") or ""
            prefix = "/media/questions/"
            name = url.removeprefix(prefix)
            if name == url or Path(name).name != name or not (
                HERE.parent / "backend/static/questions" / name
            ).is_file():
                flags.append("image_needs_review")
        if type(answer) is not int or not 0 <= answer < len(choices):
            flags.append("invalid_key")
        elif "answer" in row and row["answer"] != chr(ord("A") + answer):
            flags.append("answer_letter_disagrees")
        if any(
            re.search(r"\(alt \d+\)$", choice) for choice in choices
        ):
            flags.append("generated_answer_variant")
        if re.search(r"answer key \(quick reference\)|wait, let me recalculate", explanation, re.I):
            flags.append("editorial_text_in_explanation")
        if len(stem) >= 110 and stem.endswith("..."):
            flags.append("possibly_truncated")
        if explanation.startswith("Content standard ") or any(
            re.fullmatch(r"Alternative [ABCD]", choice) for choice in choices
        ):
            flags.append("placeholder")
        if row["subject"] == "Chemistry" and re.fullmatch(
            r"What is the mass number of .+ \(atomic number \d+\)\?", stem
        ):
            flags.append("missing_isotope_information")
        if row["subject"] == "Mathematics":
            ratio = ratio_problem(stem)
            if ratio and ratio[1] == ratio[2]:
                flags.append("equal_shares_have_no_smaller_share")
            result = expected_value(stem)
            if result is not None and [
                i for i, choice in enumerate(choices) if numeric(choice) == result
            ] != [answer]:
                flags.append("arithmetic_key_or_choices")
        signature = (row["class_level"], row["subject"], stem.rstrip(".?").casefold())
        if stem and signature in seen:
            flags.append(f"repeated_stem_with_{seen[signature]}")
        seen.setdefault(signature, item)
        if flags:
            issues.append({"id": item, "question": stem, "flags": flags})
    return {"active_questions": active, "flagged_questions": len(issues), "issues": issues}


def corrections():
    patches = json.loads((HERE / "question_corrections_2026_12.json").read_text(encoding="utf-8"))
    for patch in patches:
        before, after = patch["before"], patch["after"]
        if (
            before.keys() != after.keys()
            or not before.keys() <= set(EDITABLE)
            or not {"question", "class_level"} <= before.keys()
        ):
            raise ValueError(f"Invalid correction for source item {patch['seed_id']}")
    return patches


def apply_correction(db, patch, *, write):
    before, after = patch["before"], patch["after"]
    rows = db.execute(
        f"SELECT id, {', '.join(EDITABLE)} FROM questions "
        "WHERE subject = ? AND question IN (?, ?) AND class_level IN (?, ?)",
        (patch["subject"], before["question"], after["question"],
         before["class_level"], after["class_level"]),
    ).fetchall()
    active = [row for row in rows if row["is_active"]]
    if not active:
        return ("inactive" if rows else "missing"), [row["id"] for row in rows]
    if len(active) != 1:
        return "conflict", [row["id"] for row in active]

    row = active[0]
    # NULL was the legacy default for ordinary multiple-choice rows.
    actual = {key: row[key] for key in before}
    if "question_type" in actual and not actual["question_type"]:
        actual["question_type"] = "mcq"
    if actual == after:
        return "already_correct", [row["id"]]
    if any(actual[key] not in (before[key], after[key]) for key in before):
        return "conflict", [row["id"]]

    changed = {key: value for key, value in after.items() if actual[key] != value}
    if write:
        assignments = ", ".join(f"{key} = ?" for key in changed)
        db.execute(f"UPDATE questions SET {assignments} WHERE id = ?", (*changed.values(), row["id"]))
    return ("updated" if write else "would_update"), [row["id"]]


def content_digest(row):
    """Compare only quiz content. Ignore usage counters, which can change during play."""
    fields = {key: row[key] for key in EXPORT_COLUMNS}
    fields["is_active"] = int(fields["is_active"])
    fields["question_type"] = fields["question_type"] or "mcq"
    fields["image_url"] = fields["image_url"] or None
    fields["sub_topic"] = fields["sub_topic"] or None
    encoded = json.dumps(fields, ensure_ascii=False, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def preview_practice(db, changes, *, write):
    results = []
    targets = {entry["id"]: entry["after"] for entry in changes}
    if len(targets) != len(changes):
        raise ValueError("Multiple practice edits address the same ID")
    select = f"SELECT {', '.join(EXPORT_COLUMNS)} FROM questions WHERE id = ?"
    for edit in changes:
        # A retirement can depend on a surviving copy. If it is also being
        # edited, its own guard checks the current content in this transaction.
        keep = edit.get("keep")
        if keep:
            survivor = db.execute(select, (keep["id"],)).fetchone()
            if survivor is None or targets.get(keep["id"], content_digest(survivor)) != keep["after"]:
                results.append({"id": edit["id"], "status": "conflict", "keep_id": keep["id"]})
                continue
        update = edit["set"]
        if not update or not update.keys() <= set(EDITABLE):
            raise ValueError(f"Invalid edit for question {edit['id']}")
        row = db.execute(select, (edit["id"],)).fetchone()
        status = "missing"
        if row is not None:
            digest = content_digest(row)
            if digest == edit["after"]:
                status = "already_correct"
            elif digest != edit["before"]:
                status = "conflict"
            else:
                if content_digest(dict(row) | update) != edit["after"]:
                    raise ValueError(f"Unexpected result for question {edit['id']}")
                status = "would_update"
                if write:
                    assignments = ", ".join(f"{key} = ?" for key in update)
                    db.execute(
                        f"UPDATE questions SET {assignments} WHERE id = ?",
                        (*update.values(), edit["id"]),
                    )
                    status = "updated"
        results.append({"id": edit["id"], "status": status})
    return results


def patch_database(path, *, write=False, practice=False, live_review=False):
    if practice and live_review:
        raise ValueError("Choose a single correction batch.")
    with closing(open_database(path, writable=write)) as db, db:
        # Match and update under the same lock. Read-only runs use a stable snapshot.
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        if practice or live_review:
            filename = "live_review_corrections_2026_12_16.json" if live_review else "practice_corrections_2026_12.json"
            source = HERE / filename
            changes = json.loads(source.read_text(encoding="utf-8"))
            if live_review:
                supplement = HERE / "live_review_corrections_2026_12_16_supplement.json"
                changes.extend(json.loads(supplement.read_text(encoding="utf-8")))
            results = preview_practice(db, changes, write=write)
            # Some retirements rely on another reviewed copy remaining available.
            if write and any(row["status"] in {"missing", "conflict"} for row in results):
                raise ValueError("Practice snapshot differs. Transaction rolled back. Preview to inspect conflicts.")
        else:
            results = []
            for patch in corrections():
                status, ids = apply_correction(db, patch, write=write)
                results.append({"seed_id": patch["seed_id"], "status": status, "database_ids": ids})
        return {"counts": dict(Counter(row["status"] for row in results)), "items": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    audit_parser = commands.add_parser("audit")
    source = audit_parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--bank", type=Path, help="Flat repository question JSON")
    source.add_argument("--database", type=Path, help="Read-only SQLite snapshot")
    patch_parser = commands.add_parser("patch")
    patch_parser.add_argument("--database", type=Path, required=True)
    batch = patch_parser.add_mutually_exclusive_group()
    batch.add_argument("--practice", action="store_true", help="Use the earlier practice snapshot batch")
    batch.add_argument("--live-review", action="store_true", help="Use the 16 December content-repair batch")
    patch_parser.add_argument("--apply", action="store_true", help="Commit matched corrections")
    export_parser = commands.add_parser("export")
    export_parser.add_argument("--database", type=Path, required=True)
    export_parser.add_argument("--include-inactive", action="store_true", help="Export every question from an authorized snapshot")
    args = parser.parse_args()

    if args.command == "patch":
        report = patch_database(args.database, write=args.apply, practice=args.practice, live_review=args.live_review)
    elif args.command == "audit" and args.bank:
        report = audit(json.loads(args.bank.read_text(encoding="utf-8")))
    else:
        with closing(open_database(args.database)) as db:
            where = "" if args.command == "export" and args.include_inactive else " WHERE is_active = 1"
            rows = (
                dict(row) for row in db.execute(
                    f"SELECT {', '.join(EXPORT_COLUMNS)} FROM questions{where} ORDER BY id"
                )
            )
            report = list(rows) if args.command == "export" else audit(rows)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
