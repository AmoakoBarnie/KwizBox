#!/usr/bin/env python3
"""Compatibility entry point for the reviewed question bank tools."""
from pathlib import Path
import sys

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.question_math import expected_value, numeric
from scripts.review_question_bank import main


def find_correct_idx(q, opts):
    """Leave unknown prompts and ambiguous answers for editorial review."""
    value = expected_value(q)
    if value is None:
        return None
    hits = [idx for idx, opt in enumerate(opts) if opt and numeric(opt) == value]
    return hits[0] if len(hits) == 1 else None


if __name__ == "__main__":
    main()
