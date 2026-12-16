# Question bank review — 16 December 2026

## What was checked

KwizBox serves active questions from SQLite. The tracked JSON files are
partial seeds. Using the ordinary offline practice download with Mixed
subjects and excluding IDs already returned gave 5,439 distinct questions
across all nine accepted class codes and 16 subjects. The 4,290 IDs from the
historical PHP archive all appeared in this selection. Only question data
was used. No accounts, attempts, daily challenges or production database
files were collected.

| Class | Downloaded | Active after rehearsal |
| --- | ---: | ---: |
| B4 | 559 | 447 |
| B5 | 586 | 496 |
| B6 | 595 | 482 |
| B7 | 900 | 674 |
| B8 | 574 | 524 |
| B9 | 644 | 576 |
| S1 | 808 | 807 |
| S2 | 360 | 359 |
| S3 | 413 | 411 |
| **Total** | **5,439** | **4,776** |

The counts reflect both class moves and retirements. Every original
class/subject combination retained active questions. The downloads are a
point-in-time sample of accessible practice content. They exclude inactive
questions and separate `SHS 1`–`SHS 3` labels outside the pack endpoint's
accepted codes. Do not infer a total production row count from them.

## Decisions

The [practice manifest](../../scripts/practice_corrections_2026_12.json)
revises 1,423 questions. Changes include 299 answer index changes, 195
class moves, 526 difficulty changes and 775 explanation edits. These
counts overlap. A changed answer index may reflect rewritten choices.
The manifest also sets `is_active = 0` on 663 questions, without deleting rows.

| Group | Rows | Review decision |
| --- | ---: | --- |
| Repeated question | 458 | Keep an identified active copy. |
| Truncated question with a full copy | 23 | Keep the complete version. |
| Misaligned import | 169 | Hold for reconstruction and review of the original choices and rationale. |
| Unconfirmed grade | 13 | Hold for a confirmed curriculum indicator or an appropriate rewrite. |

The [seed manifest](../../scripts/question_corrections_2026_12.json) records
62 overlapping changes to repository sources, including 15 inactive items
and 20 chemistry questions that now state neutron counts. Each entry
records original and revised content, the decision and supporting sources.

A question should supply enough information for exactly one answer.
Check the distractors and explanation as well as the key. Assign the class
using a NaCCA indicator or an identified prerequisite. Within a class,
Easy means direct recall or recognition, Medium means an application of a
familiar method and Hard means several linked steps. Difficulty judgements
are editorial and have not been calibrated against learner results.

## Evidence and examples

| Examples from practice | Rationale and source |
| --- | --- |
| 701 and the place-value questions | Multiply a digit by its place value. Compare all choices numerically. See [NaCCA B4 Mathematics](https://nacca.gov.gh/wp-content/uploads/2019/04/MATHS-UPPER-PRIMARY-B4-B6.pdf#page=25). |
| Ratio, rounding and fraction templates | Use the smaller number of parts, ask for each share when both are equal, and remove equivalent distractors. See [B6 ratios](https://nacca.gov.gh/wp-content/uploads/2019/04/MATHS-UPPER-PRIMARY-B4-B6.pdf#page=155) and [B5 decimals](https://nacca.gov.gh/wp-content/uploads/2019/04/MATHS-UPPER-PRIMARY-B4-B6.pdf#page=100). |
| 377 class-specific applications | Replace basic calculations in JHS with [B7 number operations](https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf#page=38), [B8 standard form and significant figures](https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf#page=121) and [B9 decimal operations and rounding](https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf#page=199). |
| 419, 422 and data questions | Keep circle area and sine at [B8.3.2.1](https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf#page=176). Use [B7.4.1.2](https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf#page=113) for the mean and mode exercises moved from primary. |
| 36948987, 36949017 and storage units | Use B8 web search and B9 school blogs from [NaCCA Computing](https://nacca.gov.gh/wp-content/uploads/2023/06/COMPUTING.pdf). Distinguish binary KiB and MiB from decimal prefixes using [NIST](https://pml.nist.gov/cuu/Units/binary.html). |
| 671, 672 and food-chain diagrams | Apply the lever example at [B6.4.3.2.1](https://nacca.gov.gh/wp-content/uploads/2019/04/SCIENCE-UPPER-PRIMARY-B4-B6.pdf#page=65). Ask about the grass, grasscutter and hawk in the supplied diagram. See [B6 ecosystem interactions](https://nacca.gov.gh/wp-content/uploads/2019/06/TEACHER-RESOURCE-PACK-P1-P6.pdf#page=166) and [OpenStax on energy flow](https://openstax.org/books/concepts-biology/pages/20-1-energy-flow-through-ecosystems). |
| 36948462, 36948535, 36948774 | Match refraction and electrical calculations to [B9 Science](https://nacca.gov.gh/wp-content/uploads/2023/06/SCIENCE.pdf#page=145). The lamp uses 25 W × 8 h = 200 Wh = 0.2 kWh. |
| 36948500, 36948703, 36948714 | Correct the roles of the liver and platelets and identify the innermost planet. See [B7 Science](https://nacca.gov.gh/wp-content/uploads/2023/06/SCIENCE.pdf#page=53), [B9 circulation](https://nacca.gov.gh/wp-content/uploads/2023/06/SCIENCE.pdf#page=139), [NIDDK digestion](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works), [NHLBI blood components](https://www.nhlbi.nih.gov/health/blood-tests) and [NASA](https://science.nasa.gov/venus/venus-facts/). |
| 36948595, 36945764 and related items | Calcium has two outer electrons. Mass number equals protons plus neutrons. See [RSC electron configuration](https://edu.rsc.org/download?ac=515571) and [OpenStax on atoms and isotopes](https://openstax.org/books/biology/pages/2-1-atoms-isotopes-ions-and-molecules-the-building-blocks). |
| 36944270 | For a real image twice the object height, magnification is −2 and the positive image distance is twice the object distance. See [OpenStax optics equations](https://openstax.org/books/physics/pages/16-key-equations). |
| 36944532, 36944535, 36944894 | Ask about actual duties and a documented driver of forest loss. See [Ghana Civil Service](https://ohcs.gov.gh/about/civil-service/), [Forestry Commission](https://reddsis.fcghana.org/admin/controller/publications/Ghana%20ER_2019_%20MR_Final_Version_without_annex_123_18082022_FINAL_VERSION.pdf#page=17) and [Constitution, articles 243–244](https://judicial.gov.gh/index.php/decentralization-and-local-government). |

## Rehearse the practice update

Use an authorized, consistent SQLite backup. Work on a disposable copy
first. Keep exports private since they contain answer keys. From the root
of the repository, run the following commands.

```bash
python scripts/review_question_bank.py export --database /path/to/copy.db > questions-only.json
python scripts/review_question_bank.py audit --database /path/to/copy.db > question-flags.json
python scripts/review_question_bank.py patch --practice --database /path/to/copy.db
```

The preview is read-only. Check all conflicts and missing IDs. Each practice
edit requires its ID and a SHA-256 digest of the original or revised content,
including choices, explanation and metadata. Usage counters are excluded.
Retirements of duplicates also check the retained question. An unexpected
change or missing row rolls back the entire practice write. After reviewing
the preview, rehearse the following on the copy.

```bash
python scripts/review_question_bank.py patch --practice --database /path/to/copy.db --apply
python scripts/review_question_bank.py audit --database /path/to/copy.db
python scripts/review_question_bank.py patch --practice --database /path/to/copy.db
```

The last preview should show zero further changes. For a database built
from the older repository seeds, omit `--practice` to select the smaller
content-matched batch. This separate mode skips conflicts, missing and
inactive rows. The two batches overlap. Choose the one matching the source.

## Remaining work

The mechanical audit checks answer indices, required fields, some repeated
or broken prompts, generated alternatives and supported maths templates.
It flagged 735 distinct questions initially. After rehearsal, it flagged
none and recomputed 1,882 active maths questions. Other questions still
require individual checks of meaning, curriculum fit and visual material.
A clean audit does not establish factual accuracy for all 16 subjects.

Review the 182 held items, check the separate SHS labels against current
subject coverage and confirm remaining facts against source material.
For rollout, follow the [backup and recovery runbook](../06-deployment/BACKUP_AND_RECOVERY.md).
Quiz attempts retain issued snapshots, friend challenges can use current
keys, and downloaded practice content may remain cached until refreshed.
Verify fresh packs after rollout. Merging these files alone does not change
the Fly database.
