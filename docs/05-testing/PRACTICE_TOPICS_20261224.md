# Practice topics and reviewed questions · 24 December 2026

## Learner behaviour

The chooser starts with all topics in a class and subject. A selected topic includes all its subtopics until the learner narrows it. Valid deep links retain their selections. A named subject with no available rows cannot launch an empty round. Mixed remains a separate mode.

The Rust reviewed service builds a connection-local practice view over the normal learner view. A record must pass the original source, activity and withdrawal checks and have exactly one matching ID, class and subject in the practice map. New clients explicitly opt into that view for topic discovery, free play and offline practice. Legacy clients and Daily (including snapshots and filtered links) retain the reviewed learner view. The chooser loads matching topics when the mode changes and refuses an unavailable explicit filter rather than silently widening it. Duels still read the exact original payload for creation, retrieval and submission so old codes remain verifiable. Existing attempts retain their snapshots. No production questions or progress entries are rewritten by the mapping. Old offline packs and topic history can retain earlier labels. The Python reference backend and the separate detailed standards manifest are unchanged.

## Curriculum evidence and limitations

Every group in backend-rust/src/reviewed_curriculum.json links to one or more curriculum PDF pages. Sources include subject tables of contents and lesson pages. The map groups reviewed questions by strand and sub-strand and covers only populated paths. It does not certify every historical indicator or represent official approval. S1 to S3 Mathematics uses Core Mathematics, Elective Mathematics uses Additional Mathematics. Computing, ICT and Agricultural Science retain their own paths. No separate Agriculture questions are inferred.

A second review changed 35 placements, including Primary 4 slides, Primary 5 decimal work, JHS 2 Pythagoras, JHS 3 lunar eclipses, SHS 2 party systems and definite integration and SHS 3 appointments. SHS 3 Computing storage performance belongs with the printed Algorithm and Data Structure heading at 3.2.1, PDF pages 91 and 93. The AI lesson is under App Development. The JHS 3 HTML link example is an editorial fit to Web Technologies, whose lesson concentrates on blogs.

## Scope and test results

The 2,790 existing payloads remain byte-equivalent as JSON data. The two sets of 12 include the proposed Basic 5 English and French items with eight other drafts held, and five short pools in Basic 5 and 6 PE, Basic 7 and 9 English and SHS 3 Computing. The earlier duplicate corpus also contained PR 73 itself. After excluding those twelve, independent comparison covered 10,970 other distinct prompts. The screening included exact, masked and conceptual comparisons. No answer changes were needed. Practical skills and writing production require separate assessment.

Local SQLite simulations used the archived 7,890-row inventory. Existing withdrawal and edit safeguards, unchanged challenge payloads, integrity, unique IDs, rollback and each filter's full ID set were checked. For the combined catalogue, all 72 populated class and subject pairs have at least 12 questions. Of 284 topics, 65 reach 12. Of 620 subtopics, 34 reach 12 and 157 have only one. These figures precede withdrawals, Daily dates and difficulty filters.

Run `python3 scripts/build_reviewed_topics.py --check`, `python3 -m unittest discover -s scripts/tests -q` and `node --test frontend/tests/quizRules.test.js`. The validator prints a practice index when run without --check and never overwrites the standards manifest.

## Operations

Verify CI on the actual revision, use the Rust deployment configuration and retain the prior image and a verified database backup. Inspect active batches and withdrawals on the mounted database before adding anything. Deploying the image alone does not activate any missing rows. Dry-run each missing batch with the existing install-reviewed-authored command. Stop for a partial or conflicting batch. For an absent batch, use the backed-up transactional installation with a distinct backup. Verify the inventory, health, topic-only round, narrowed round, Daily, saved practice and a duel. Confirm the new Daily start day is still future UTC immediately before installing. All 37 previously absent items are gated to 26 December 2026 UTC; refresh only genuinely absent IDs if the actual installation day advances. If any are missing, avoid changing an in-progress Daily pool. Production verification is separate from this simulation.

## Independent release correction (24 December)

The earlier merged build changed existing filtered Daily rounds. The corrected selector keeps the old competition taxonomy and exact payload while grouping Free play by the NaCCA practice map. No migration or apportionment of historical mastery is performed. The replacement B6 PE item is -1132313 (B6.4.1.4.2); -1132304 is held because its calculation did not test the stated PE skill. Core Maths question 36944326 is correctly placed in Algebraic Reasoning / Patterns and Relationships (official Core Mathematics PDF p.82, 1.2.2.LI.1). Two B8 English items have clearer wording. All 37 keys were independently solved; cited indicators checked on official PDFs, with indexed official NaCCA page results for nine primary French indicators when the direct PDF returned an error. Exact duplicate screening against the 7,890 archived and 2,777 reviewed rows (8,755 unique stems) and within the batch found no exact hits. Reviewed nearest candidates for conceptual distinctions; no claim of formal approval.

Dec 24 and Dec 25 ordered Daily comparisons: 22,583 of 22,583 old selectors unchanged on each day. Existing 2,777 complete reviewed payloads equal the 6ff50172 baseline. The new practice mapping reaches 12 in all 72 populated class-subject pools if the 37 are installed; new rows enter Daily only after the date gate.

Local check: 48 Python tests passed, frontend build and 85 Node tests passed. Rust compilation and browser regression require hosted CI. No production writes yet.
