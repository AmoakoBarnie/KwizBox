# Question bank review — 16 December 2026

## Reviewed release for Fly

The [release catalogue](../../backend-rust/src/reviewed_questions.json)
contains 2,006 questions selected from the 5,439 retrieved. It withholds
3,433, including items that passed the structural audit. This is an
AI-assisted editorial and mathematical review. It has no independent
teacher sign-off. Subject coverage varies.

| Class | Eligible in the rehearsal |
| --- | ---: |
| B4 | 194 |
| B5 | 250 |
| B6 | 224 |
| B7 | 324 |
| B8 | 245 |
| B9 | 307 |
| S1 | 344 |
| S2 | 63 |
| S3 | 55 |

- **Calculation** covers 1,538 items in reviewed maths templates. Recompute
  each answer and check that all four choices are numerically distinct.
- **Isotope** covers 20 items. Add the proton and neutron counts and check
  the key. Atomic number alone cannot identify an isotope.
- **Editorial** covers 448 selected questions, including reworked science,
  computing and senior subjects. The release includes further clarifications
  such as independent fair coin tosses, the standard ABO inheritance model
  and French accents. Items requiring a diagram remain outside this release.

For grade and subject context consult the [Ghana Ministry of Education
curriculum materials](https://curriculumresources.edu.gh/) and the NaCCA
references below. Additional checks include the [presidential term](https://www.judicial.gov.gh/index.php/the-executive),
[fundamental rights](https://judicial.gov.gh/index.php/fundamental-human-rights-and-freedom),
[UDHR](https://www.un.org/en/about-us/universal-declaration-of-human-rights),
[HDI](https://hdr.undp.org/data-center/human-development-index),
[DNA replication](https://openstax.org/books/biology-2e/pages/14-3-basics-of-dna-replication),
[comparative advantage](https://openstax.org/books/principles-economics-3e/pages/33-key-concepts-and-summary),
[Matthew 5](https://bible.usccb.org/bible/matthew/5) and the
[five pillars](https://www.metmuseum.org/ja/learn/educators/curriculum-resources/art-of-the-islamic-world/unit-one/the-five-pillars-of-islam).

### Rollout and withdrawal

Deploy the Rust and frontend build together with `fly-rust.toml`. No
production SQL patch is needed. The Fly app name or the presence of
`KWIZBOX_REVIEWED_ONLY` activates the catalogue on every pooled connection.
Other local builds can use synthetic questions for development and parity.
The separate Python backend does not implement this production filter.

The active database ID, subject and original or reviewed class/stem pair
must match. The catalogue supplies every displayed field and the grading
key. New or edited drafts do not enter the release automatically. For
immediate withdrawal set the row inactive. An option-only edit leaves the
previously reviewed choices in use. To publish changes review the full
question, explanation, distractors, class and evidence, update the
catalogue, bump the saved-pack release in `frontend/src/offlinePractice.js`
and rerun the tests. Keep the source class and stem for matching.

Verify the current snapshot before rollout. After deploying compare fresh
offline packs with the catalogue for every class. Check that normal packs
omit keys, daily selections agree between browsers and unknown questions
are unavailable. Each Basic class has at least 12 questions in each
subject in the rehearsal. Senior subjects with fewer than 12 support short
practice packs and cannot start a 12-question friend challenge. Existing
attempts keep their issued snapshots. Older devices must load the updated
frontend before it can reject previous offline packs.

## Earlier database correction rehearsal

The broader patch below is separate maintenance work. Passing that audit
does not admit a question to the reviewed release.

### What was checked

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

## Follow-up: December 16 live correction batch

A read-only scan returned 5,439 distinct active questions across the nine
fresh-play class codes. All nine pools were exhausted and rechecked.
Separate SHS database labels, inactive rows, and historical/offline device
snapshots are not part of that public-pack inventory.

The follow-up manifest stages content repairs and source-backed rewrites
for exact live rows. It contains only the edits and row digests, not a
production export. Preview against an authorized **disposable copy**:

```bash
python scripts/review_question_bank.py patch --live-review --database /path/to/copy.db
python scripts/review_question_bank.py export --include-inactive --database /path/to/copy.db
```

The preview makes no changes. Apply only on the disposable copy after every
row matches; an unexpected row rolls back the write. This manifest does not
publish a question or change which IDs are in the reviewed catalogue.
Review the resulting question, source, class, subtopic and difficulty
before admitting it to that catalogue. Keep the full private export out
of Git and validate the paired frontend/backend release before rollout.

Science repairs in the follow-up batch are bound to the snapshot's exact
original payload. They do not certify the untouched class, topic, subtopic
or difficulty. A reviewed row can explicitly retain its original subject
for database matching while serving a different reviewed subject. Both
identity pairs still require the matching class and prompt; a third
subject is not eligible.

After a paired rollout, sample fresh packs against the deployed
catalogue with `python scripts/verify_reviewed_learner_packs.py
https://kwizbox-gh.fly.dev`. It reports IDs and differing fields without
printing answer keys. The smoke check is not a full inventory or a
substitute for daily, challenge, and cached-pack checks.

An authorized questions-only export later reconciled **7,890** rows: all
5,439 sampled learner IDs and 2,451 additional active entries with separate
SHS class labels. No player/account rows are in this change. The added
maths repairs replace equivalent choices, use set notation, and clarify
union. The added physics repairs state that the given force is the net
force and preserve the independently recalculated answer. The expanded
788-row draft was previewed, applied and re-previewed on a disposable
copy of the full question-only snapshot: 788 matches, 788 changes, 788
already correct on repeat, and integrity OK. This does not enroll any
additional database class in the learner app.

The draft supplement adds 16 source-backed humanities repairs and removes
26 irrelevant or answer-revealing illustrations where the prompt is
standalone. Against the same disposable 7,890-row question projection,
the combined 830 edits matched, applied and replayed idempotently; SQLite
integrity and the row count were unchanged. Passing this rehearsal does
not approve the edited questions for release or apply anything to Fly.

The next draft adds 105 exact-prompt Maths topic or subtopic fixes and
18 Science and Physics wording, explanation, or distractor fixes. All
953 proposed edits previewed and replayed on a temporary copy of the
frozen 7,890-question snapshot. A second application found all edits
already correct; the question count and database integrity were unchanged,
and a test rollback restored the original fields. This is repair evidence,
not approval of the revised catalogue or a live deployment.

A further 452 draft records contain 340 Maths difficulty/topic/subtopic
fixes, 84 Computing label-only fixes, and 28 database-only Chemistry
content fixes. Grade and subject are unchanged. The difficulty labels
are editorial judgments informed by the NaCCA curriculum, not an
empirical score. Repeat replay of all 1,405 unique edits on the frozen
7,890-question disposable projection changed no untouched field;
a second application found them already correct, SQLite integrity
passed, and rollback restored the original rows. Nothing here authorizes
a production patch or a reviewed-only deployment.

This next draft contains 148 additional repairs: 51 grade-preserving
rounding rewrites tied to specific primary Maths indicators, 57 Science
content rewrites, 23 Computing factual/wording repairs, and 17 Physics
difficulty retags with assigned-year evidence. The old nearest-whole
rounding variants must not inherit approval from the legacy catalogue.
The complete 1,553-edit suite matched and reapplied idempotently against
all 7,890 frozen question rows in a disposable SQLite projection, with
unchanged fields, passing integrity, and a verified rollback. This draft
does not change the production question store or the learner catalogue.

The next draft adds 208 new exact repairs and extends four earlier edits with
reviewed metadata without changing their existing repairs. All 1,761 edits
applied and replayed idempotently on the 7,890-question disposable projection.
A separate private paired trial verified that all 822 candidate payloads
matched the app’s read view before and after a test patch. SQLite integrity
and rollback passed, with no untouched field changed. The trial is not the
shipped catalogue; subject coverage remains insufficient for a live rollout.

A further 216 new corrections and six superseding, independently
reviewed same-grade replacements bring the draft to 1,977 distinct
source-guarded edits. All edits patched, replayed, and rolled back on the same
7,890-question disposable database. All 1,044 separately approved candidate
payloads remained bit-for-bit unchanged at the learner view across the replay.
This editorial draft does not update the shipped question catalogue. A rehearsal
kept all 53 class-and-subject selections, but topic-specific breadth still needs
attention. Do not apply this full editorial patch to production as a release.

A topic-coverage review adds 103 new exact corrections and reconciles
seven existing draft IDs, one of which already matched the final digest. This
brings the editorial draft to 2,080 distinct IDs. All applied and
replayed idempotently in the 7,890-question disposable projection and then
rolled back cleanly. The separately verified private view contained
1,155 exact payloads before and after the rehearsal. This change does
not replace the shipped catalogue or deploy any questions.

A topic-coverage review adds 32 new exact corrections and closes additional
full topic packs without changing existing approved rows. This
brings the editorial draft to 2,112 distinct IDs. All applied and
replayed idempotently in the 7,890-question disposable projection and then
rolled back cleanly. The separately verified private view contained
1,188 exact payloads before and after the rehearsal. This change does
not replace the shipped catalogue or deploy any questions.

A topic-coverage review adds 18 new exact corrections and closes additional
Computing topic gaps and broadens SHS3 French Grammar. This
brings the editorial draft to 2,130 distinct IDs. All applied and
replayed idempotently in the 7,890-question disposable projection and then
rolled back cleanly. The separately verified private view contained
1,206 exact payloads before and after the rehearsal. This change does
not replace the shipped catalogue or deploy any questions.

## Reviewed serving release

The production add-only release compiles 1,206 exact vetted question payloads.
It keeps every previously offered class-and-subject selection. The broader
2,130-change editorial manifest is not a production database patch; held
items are not served and no original question or completed score is deleted.
Earlier saved offline packs require a new download after the client updates.
An existing open friend code without an exact stored question version may
require recreation; completed scores remain available.


## Additive question expansion

This follow-on adds 21 fully checked questions without modifying any existing
reviewed question, for 1,227 in the proposed serving catalogue. B5, B6 and B8
Computing, B5 and B9 Science, and SHS1 English each reach 24 distinct
questions. SHS3 French Grammar reaches 12. Previous reviewed offline packs
remain valid. The complete editorial audit patch now has 2,151 distinct IDs;
it is not a production database patch.


## Further additive coverage

This 77-question vetted cohort preserves the prior 1,227 serving records
unchanged. All 53 class-and-subject selections now have at least 12 choices.
Each admitted historic SHS2/SHS3 RME or SHS3 French question was checked
against its exact assigned year, and only its explicit reviewed ID is routed
from a literal source label to the canonical grade. An assigned-year chain-rule
question is routed to SHS2 Elective Mathematics instead of Core. Each mapping
is catalogue-only, with the original question identity retained; there is no
blanket relabeling or raw production data edit. One superseded raw draft
entry is omitted because the exact historic source identity is needed by its
reviewed overlay. The editorial draft now covers 2,200 distinct row edits;
the broader manifest is not a production release input.


## Further reviewed depth and variety

This additive candidate contains 1,377 vetted questions and preserves all prior
1,304 served records exactly. SHS3 French and B8 Science can now offer two
distinct 12-question quizzes. Seven French learner items map individually
verified literal SHS year labels to the same canonical school years; their raw
records are not changed. The revised editorial-only manifest describes 2,266
draft edits and is not applied to a live database.


## Further vetted additions

This additive cohort brings the compiled catalogue to 1,409. All 1,377
prior exact vetted payloads stay unchanged. B9 Mathematics, SHS1 Chemistry,
SHS2 Economics, SHS2 Geography and SHS2 French now each have enough distinct
items for two 12-question rounds. The 18 new historical grade overlays are
same-year source-bound records reviewed individually; original database rows
are not rewritten. The editorial-only workflow tracks 2,280 raw draft edits
that are not applied during deployment.


## Continued subject breadth

This additive 60-question candidate brings the bank to 1,469 and preserves the
1,409 existing reviewed items exactly. SHS2 Government, SHS3 English and SHS1
ICT now have 24 distinct items each. Six same-year Government mappings are
bound to their historical source identities; the raw database is not moved or
patched. The reviewed editorial-only manifest now records 2,334 draft edits.


New reviewed questions are available for ordinary practice and friend games
on release. The day’s scored daily quiz does not change halfway through the
UTC day: the 60 additions join the daily pool on 2026-12-17 UTC. Withdrawal of
invalid items is still immediate. Existing attempts and offline packs retain
their original reviewed contents.


The container build pins the four exact base/frontend manifests from the
previous verified release (CI run 49893689887), using their public cached
copies on Google Artifact Registry. The Dockerfile parser, Node, Rust and
Debian image identities are unchanged; the build no longer depends on
Docker Hub's token service being available.

## Continued review coverage

This additive 55-question cohort contains 1,524 vetted questions and preserves
all 1,469 preceding reviewed payloads exactly. All 53 class-and-subject groups
can fill one 12-question quiz and 34 can fill two distinct quizzes. Thirteen
additional source-bound same-year overlays keep their original historical
database identity. Newly admitted content is available immediately in practice
and uses next-UTC-day daily eligibility so in-progress daily quizzes keep
the previous group of vetted choices. The 2,376-entry review manifest is not
a live database input.


## Further 35-question review cohort

The 1,559-question catalogue preserves all prior 1,524 serving payloads.
All 53 grade/subject groups can fill 12 questions; 37 can fill two distinct
rounds. The additions cover SHS2 Physics, Chemistry and ICT, SHS1 Social
Studies and SHS3 Geography and Elective Mathematics. The ICT question
that requires an actual accessible chart stays out until that media exists.
Ten individually proven source mappings (including one Core-to-Elective
SHS3 correction) preserve historical IDs and are catalogue-only. The
editorial manifest keeps 2,401 proposed exact row corrections and is not
a production deployment input.


## Additional 26 vetted questions

The 1,585-question catalogue preserves the previous 1,559 locally reviewed
serving payloads, and all 1,524 identities in the preceding release candidate.
The two privately checked cohorts can be released together as 61 additions.
All 53 groups can still fill one quiz; 39 can fill two distinct rounds.
The next group contributes SHS2/SHS3 ICT and Agricultural Science,
SHS3 Economics and Social Studies, and SHS3 Elective Mathematics.
Seven exact same-year label mappings and two subject-specific Elective
Mathematics mappings are catalogue-only. Original IDs remain untouched.
The 2,418-row guarded editorial draft is not a production input.


## Additional 14 vetted questions

The 1,599-question proposed catalogue adds two SHS3 ICT questions, four
SHS2 Elective Mathematics questions, and eight SHS2/SHS3 Social Studies
questions while preserving the exact previous serving versions. All 53
grade/subject groups support a full round and 40 support two separate
rounds, now including SHS3 ICT. Seven individually checked historic SHS
labels and four same-year Core-to-Elective subject corrections are
read-view mappings only. Do not apply the 2,421-row editorial draft to
production for this release.


## Next additive review pass

This candidate adds 39 individually corrected questions over the 1599 verified baseline, keeping all previous learner payloads unchanged. All 53 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 15 individually corrected questions over the 1638 verified baseline, keeping all previous learner payloads unchanged. All 53 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 47 individually corrected questions over the 1653 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.

SHS 1 Economics and French are complete new practice pools. Only these two exact named Daily scopes may use their named-launch IDs on the launch date; Mixed and the previously released grade/subject scopes use the ordinary activation date.


## Next additive review pass

This candidate adds 18 individually corrected questions over the 1700 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 33 individually corrected questions over the 1718 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 33 individually corrected questions over the 1751 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 18 individually corrected questions over the 1784 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 16 individually corrected questions over the 1802 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 12 individually corrected questions over the 1818 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 19 individually corrected questions over the 1830 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 18 individually corrected questions over the 1849 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 22 individually corrected questions over the 1867 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Next additive review pass

This candidate adds 15 individually corrected questions over the 1889 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Upper Primary Science and SHS 3 curriculum review

This candidate adds 19 individually checked questions (15 Upper Primary Science, three SHS 3 Religious and Moral Education, and one SHS 3 Government) over the 1904 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Upper Primary Mathematics and Medium Science review

This candidate adds 18 individually checked questions (16 Upper Primary Mathematics and two Medium Science) over the 1923 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Same-year SHS French review

This candidate adds 15 individually checked questions (seven SHS French repairs and eight newly written variants on held SHS French IDs) over the 1941 verified baseline, keeping all previous learner payloads unchanged. All 55 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## First SHS 1 Geography practice pool

This candidate adds 12 individually checked questions (12 individually vetted SHS 1 Geography questions) over the 1956 verified baseline, keeping all previous learner payloads unchanged. All 56 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## First SHS 1 Religious and Moral Education practice pool and Maths

This candidate adds 17 individually checked questions (15 SHS 1 Religious and Moral Education questions: four same-skill repairs and 11 new replacements, plus two SHS 1 Maths metadata repairs) over the 1968 verified baseline, keeping all previous learner payloads unchanged. All 57 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## SHS Physics and first SHS 1 Government practice round

This candidate adds 24 individually checked questions (12 vetted SHS Physics and 12 SHS 1 Government questions, including explicitly new same-year replacements and repaired original skills) over the 1985 verified baseline, keeping all previous learner payloads unchanged. All 58 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Basic 7–9 Computing curriculum review

This candidate adds 12 individually checked questions (12 same-route Basic 7–9 Computing questions) over the 2009 verified baseline, keeping all previous learner payloads unchanged. All 58 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Basic 9 Mathematics curriculum review

This candidate adds 15 individually checked questions (15 separately authored, assigned-year Basic 9 Mathematics replacements on unserved B9 identities) over the 2021 verified baseline, keeping all previous learner payloads unchanged. All 58 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## First SHS 1 Agricultural Science practice round

This candidate adds 12 individually checked questions (12 same-year, independently checked SHS 1 Agricultural Science bodies on unserved originals) over the 2036 verified baseline, keeping all previous learner payloads unchanged. All 59 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Basic 8 Maths and Science review

This candidate adds 27 individually checked questions (27 exact Basic 8 questions, twelve Mathematics and fifteen Science) over the 2048 verified baseline, keeping all previous learner payloads unchanged. All 59 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Upper JHS Computing skill review

This candidate adds 13 individually checked questions (13 individually vetted Basic 7–9 Computing questions) over the 2075 verified baseline, keeping all previous learner payloads unchanged. All 59 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## First-year SHS Maths breadth and Basic 7 Science review

This candidate adds 31 individually checked questions (16 distinctly authored same-year SHS 1 Maths and 15 vetted Basic 7 Science questions) over the 2088 verified baseline, keeping all previous learner payloads unchanged. All 59 grade-and-subject groups support a full round. The UTC daily quiz retains today's pool; added items become eligible 20261218. The catalogue contains reviewed overlays only; the editorial rehearsal is not a production database operation.


## Basic 6 Science and SHS 1 Maths review

This candidate adds 12 individually vetted Basic 6 Science questions over the 2119 baseline: one original skill corrected and 11 distinct, purpose-written same-year replacements, plus one SHS 1 Maths item with corrected topic metadata and unchanged wording, options and key. The replacements are not approvals of the archived wording. Prior learner payloads and today’s UTC Daily pools are unchanged; the new questions become eligible 20261218. The release uses reviewed overlays only, with no production question or learner database edits.


## Basic 4–7 Maths and Basic 5 and 9 Science review

This candidate adds 17 vetted practice questions over the 2132 baseline: nine Basic 4–7 Maths originals (eight metadata-only fixes and one same-skill choice repair), three Basic 5 Science questions (one original skill corrected and two distinct, purpose-written same-grade replacements), and five Basic 9 Science same-skill corrections. The new replacement bodies do not approve archived wording. All previously served payloads and the active UTC Daily pools stay unchanged. The additions become eligible 20261218. The release includes only reviewed overlays and no production data edits.


## Science, Maths, Computing, and Economics review

This candidate adds 22 vetted practice questions over the 2149 baseline: seven same-skill Basic 4 and Basic 8 Science repairs; two Maths originals with one explanation and one metadata correction; five Basic 6 Computing questions including four same-skill repairs and one distinctly authored Liveware question aligned to the exact same grade; and eight corrected same-year Economics originals. The historic Liveware carrier stem remains unapproved, and literal Economics year labels match the same serving grade only. All existing payloads and the current UTC Daily pools remain unchanged. The additions become eligible 20261218. The release changes reviewed overlays only, not production data.


## Ten same-skill Maths, Science, Computing and Social Studies repairs

This candidate adds ten vetted practice questions over the 2171 baseline: three Maths, two Basic 7 Science, two Basic 4 Computing, and three same-year SHS Social Studies originals. All original grade and subject identities, previously served payloads and current UTC Daily pools stay unchanged. The additions become eligible 20261218. Only reviewed overlays change.


## Basic 7 Science and Basic 5 Computing four-question review

Four same-skill repairs over the 2181 baseline: two Basic 7 Science and two Basic 5 Computing. Existing payloads and today’s UTC Daily pools are unchanged; additions are eligible 20261218. Reviewed overlays only.


## Eleven same-skill Maths, Science, Computing and Government corrections

Eleven vetted original-skill corrections over the 2185 baseline: three Mathematics, four Basic 6 Science, two Basic 7 Computing, and two same-year Government. No source grade or subject reassignment and no authored substitutes. Existing practice payloads and current UTC Daily pools remain unchanged. New items are eligible 20261218. Reviewed overlays only.


## Fourteen Maths, Science and Computing original-skill corrections

Fourteen vetted originals over the 2196 baseline: seven Basic 4 Maths (three metadata-only and four same-skill wording, explanation or option repairs), five Basic 9 Science and two Basic 9 Computing same-skill fixes. All prior payloads and active UTC Daily pools are unchanged. New questions become eligible 20261218. Only reviewed overlays change.


## Basic 5 Science and Basic 8 Computing repairs

Five exact-year same-skill originals over the 2210 baseline: three Basic 5 Science and two Basic 8 Computing, each individually vetted. Existing practice and current UTC Daily pools remain untouched. The additions become eligible 20261218. Only reviewed overlays change.


## Seven Basic 4 Science, SHS 2 Maths and Agricultural Science original-skill corrections

Seven exact-year answers and explanations over the 2215 baseline: one Basic 4 Science, one SHS 2 Core Mathematics, and five SHS 2/3 Agricultural Science originals. No source class or subject reassignment. Existing practice payloads and active UTC Daily pools are untouched. The additions become eligible 20261218. Only reviewed overlays change.


## Six further original-skill corrections

Six vetted originals over the 2222 baseline: two Basic 8 Science, three Basic 9 Computing, and one SHS 1 Economics. Previously served questions and current UTC Daily pools are unchanged. Additions become eligible 20261218. Reviewed overlays only.


## Four Basic 5–7 original-skill corrections

Four vetted originals over the 2228 baseline: one Basic 5 Maths historical answer/body verified and its metadata corrected only in the reviewed catalogue, one Basic 7 Science clarification, and two Basic 6 Computing same-skill fixes. No historical guards or raw learner records changed. Previous payloads and active UTC Daily pools stay unchanged. The new entries become eligible 20261218.


## Four Basic 4 Science and Basic 5 Computing original-skill corrections

Four vetted originals over the 2232 baseline: one Basic 4 pond ecosystem question and three Basic 5 Computing questions on sharing only necessary details, independent email verification and interpreting a connected sensor reading. Only the reviewed catalogue changes. Prior practice payloads and active UTC Daily pools remain unchanged; the additions become eligible 20261218.


## Two Basic 6 Science original-skill corrections

Two vetted Basic 6 originals over the 2236 baseline: a rocky-shore interaction between a living thing and its physical environment, and the effect of warming on how often very hot days occur. Prior practice payloads and active UTC Daily pools remain unchanged. Additions become eligible 20261218. Only reviewed overlays change.


## Two Basic 8 Science soil-property corrections

Two vetted original-skill questions over the 2238 baseline: compare the water retained after free drainage for two soil textures, and infer the property described by tactile evidence. Prior practice payloads and active UTC Daily pools remain unchanged. Additions become eligible 20261218. Reviewed overlays only.


## Seven Basic 7 Science, Basic 8 Computing and SHS 3 Economics corrections

Seven vetted originals over the 2240 baseline: five Basic 7 Science, one Basic 8 Computing on the internet as a collection of networks, and one SHS 3 Economics verified against both the immutable archived source and its historical correction. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Basic 5 Science carbon dioxide clarification

One vetted same-skill Basic 5 original over the 2247 baseline identifies carbon dioxide emitted by petrol vehicles and explains its warming effect, without claiming that carbon dioxide has the largest natural greenhouse effect. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Two Basic 9 Science original-skill clarifications

Two vetted same-skill Basic 9 originals over the 2248 baseline: distinguish a fibrous animal feed from a cereal energy feed as a classification task, and identify which blood vessels carry oxygen-rich blood from the lungs to the heart. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Five Basic 4 Science and SHS Physics clarifications

One vetted Basic 4 Science original on a local effect of burning fossil fuels and four SHS Physics academic questions. The Physics catalogue uses the independently checked historical bodies with corrected topic and difficulty metadata only, without rewriting the archive or existing guards. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Four same-year SHS Agricultural Science concept corrections

Four independently assessed SHS 2 and SHS 3 non-operational original skills over the 2255 baseline: farm accounts, classify a tractor’s role, identify a nutrient category and recognise an agroforestry example, all within the same original year. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Eight canonical SHS Chemistry original-skill clarifications

Eight vetted canonical SHS Chemistry repairs over the 2259 baseline, each with exact year and one correct choice. They cover abstract bonding, equilibrium, molecular terminology and pH models without practical chemical instructions. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Basic 8 Science green-economy action clarification

One vetted Basic 8 original-skill correction describes the environmental benefit of wind power when it actually replaces an equal amount of diesel generation, without suggesting no other impacts. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Eight Basic 4, 5 and 7 Science and SHS Chemistry original-skill clarifications

Eight same-grade originals over 2268: Basic 4 mammal classification and Basic 5 energy transformation from independently verified historic bodies; Basic 7 animal-production concepts and one mangrove adaptation; and SHS abstract ionic-charge and alkane-formula concepts. These are passive classroom questions without practical procedure. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Four same-year SHS Biology and ICT original-skill corrections

Four independently vetted original skills over 2276: textbook cell membrane permeability, identifying the processor, identifying ciphertext as a defensive concept and recognising a browser for collaboration. Two ICT recognition items use Easy rather than Medium after an editorial difficulty review. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Eight Basic 8 Science and SHS Chemistry and ICT clarifications

Eight vetted original skills over 2280: three Basic 8 Science questions on suitable scraps, food producers and climate effects; two abstract SHS 3 Chemistry questions; and three SHS 1 ICT recognition items. Five dated historical bodies are preserved as reviewed catalogue overlays, not production repairs. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Seven Basic 7 Science and SHS 1 Biology clarifications

Seven original skills over 2288: five Basic 7 Science catalogue-only corrections independently verified against their historical records, covering work units, plant adaptation, energy calculation, mirrors and a nutrient role; two canonical SHS1 Biology items on basic vision and cellular transport. No operational instructions. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Three SHS Chemistry and Biology clarifications

Three original skills over 2295: abstract equilibrium interpretation and standard-state pressure with exact historical bodies, and a SHS3 explanatory item on red blood cells and oxygen movement across respiratory and transport systems. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Six final SHS 3 Biology original-skill corrections

Six same-grade vetted classroom Biology questions over 2298: ordinary chromosome-set recognition, fictional simple inheritance, a passive ecological cycle outcome and basic cellular energy/location distinctions. Seven other exact items remain held and one was excluded without factual adjudication. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Second-pass Economics and Biology corrections

Four original skills over 2304: three same-year economics questions from previously held records and one bounded fictional textbook inheritance question from the separate previously excluded set. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Two corrections from the prior factual-review backlog

Two previously unadjudicated Basic 7 Science questions now have exact curriculum and independent factual proof: recognise physical digestion and identify why nutrient absorption benefits from villi. Concepts only, not medical guidance. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Ten repairs from fact-checked questions that were on hold

Ten exact same-skill, same-grade questions over 2310: primary and junior-secondary Science, a Biology difficulty correction and a definition-only SHS Physics item. All were previously fact-checked and held, not from the unverified set. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.


## Two additional same-year Chemistry math corrections

Two previously fact-checked SHS2 holds qualified: a theoretical pH calculation and a formula-mass concentration example using anonymous textbook values. No practical preparation or procedure. Prior practice payloads and active UTC Daily pools stay unchanged. The new items become eligible 20261218. No raw data or historical guards change.

## 24 December 2026 · Reviewed practice topics

All 24 new keys passed an independent solve and distractor review. No duplicates found in the screened corpus. The total is now 2,814 in the catalogue. The earlier indicator evidence does not cover every historical prompt. See docs/05-testing/PRACTICE_TOPICS_20261224.md for scope and release checks.

## 26 December 2026 · Proposed SHS question expansion

The proposed batch `2026-12-26-shs-three-pools-reviewed` uses IDs −1132601 through −1132636. See KWIZBOX_SHS_36_20261226.json for each key, assessment, standard, indicator, physical PDF page, references and payload digest. The numbers in the scenarios are teaching examples. Seven new practice paths supplement nine existing paths. Prior IDs keep their payloads and classifications.

Before any rollout, obtain explicit approval. Compare main and other pending changes again, including their IDs, topic paths and count assertions. Run the Python suite, the Rust suite and the ignored Daily simulation. Confirm reviewed-only mode and the same existing rotation setting on all replicas. Use the operator maintenance check on the live database. Expect exactly 36 planned inserts and zero collisions. Validate a fresh backup and use only the batch-specific transactional installer. Check 36 active matches in both learner and practice views, including four Hard per target batch.

Daily eligibility is provisionally 27 December 2026 at 00:00 UTC, the date used by the existing Rust simulation. No named exception applies. Stage and verify every instance before that boundary. If time is insufficient, move all 36 dates, evidence and release tests to a later future UTC boundary and rerun the comparisons before release. Keep historical gates and the running rotation epoch fixed. Recheck possible one-day overlap when changing a pool mid-rotation. Practice can see installed rows before Daily. If checks fail before activation, hold the rollout. Preserve issued attempts, answer snapshots and scores. Never reseed, delete history or change an active Daily pool mid-day.
