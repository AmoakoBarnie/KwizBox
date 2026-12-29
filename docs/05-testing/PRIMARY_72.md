# Primary practice review

28 December 2026 · [Source revision](https://github.com/AmoakoBarnie/KwizBox/commit/12cb8739d526882f9b2990ecb06fd07e2b335b39) · [Coverage and item evidence](PRIMARY_72.json)

## What learners gain

A full round uses 12 questions. Six of the 76 class and subject groups had exactly one round in the reviewed catalogue. The proposal adds one more round to each. It keeps all previously published topic paths and gives every new question four choices and a short explanation.

| Class | Subject | Questions before | Questions after | Single-question subtopics before | Single-question subtopics after |
| --- | --- | ---: | ---: | ---: | ---: |
| BS4 | French | 12 | 24 | 8 | 0 |
| BS4 | History | 12 | 24 | 4 | 0 |
| BS4 | Physical Education | 12 | 24 | 4 | 0 |
| BS5 | French | 12 | 24 | 6 | 0 |
| BS5 | Physical Education | 12 | 24 | 5 | 0 |
| BS6 | Physical Education | 12 | 24 | 4 | 0 |

The 72 questions cover 23 topics, 41 subtopics and 45 curriculum indicators. Across the entire practice map the number of topics with one question falls from 22 to 14. The number of subtopics with one question falls from 148 to 117. These counts use the curriculum map for practice, including all formats. The reviewed catalogue grows from 3,752 to 3,824 rows. Classic play grows from 2,942 to 3,014 before filters, withdrawals and Daily dates. A narrow filter can still return fewer than 12 questions.

## How to review

1. Check the [questions](../../backend-rust/src/reviewed_questions.json) against the [evidence](PRIMARY_72.json) by ID. Each group gets three keys in each position. There are 24 Easy, 31 Medium and 17 Hard items, with all three levels in each group. None of the six groups previously had a Hard item.
2. Read the French dialogues, timetable changes and descriptions. In History, check that conclusions follow from the evidence. PE questions assess choices, movement knowledge and teamwork. Learners still need practical assessment.
3. Two AI reviewers independently solved the items without keys, exchanging groups after edits and shuffling the options for the second pass. The review clarified who is calling, how to count valid attempts and what makes a team goal inclusive. A shared dance goal replaced a similar passing task. Indexed NaCCA pages support the French entries. The Ministry of Education PDFs support History and PE. Teacher sign-off and formal approval remain separate.
4. The duplicate check compared normalised text and a second version masking numbers and common names. It screened 8,263 distinct prior stems from repository JSON and question backups, plus all pairs within this batch. Neither check found a repeat. Similarity review included the closest matches. For example, the question on Ghana’s first President asks about the office in 1960. An earlier SHS Government item asks about the 1964 change in the party system.

## Local test record

The initial run used the original base 202b0a9. The counts and prefix checks above now include the 120 listening questions from 12cb873. The SQL checks used disposable SQLite databases.

- `python3 scripts/build_reviewed_topics.py --check` passed.
- `python3 -m unittest discover -s scripts/tests -v` passed all 89 tests. An initial run exposed historical counts that included the new batch and an indicator format assumption. Historical tests now select their original cohorts. The two affected History items check the exact code printed on PDF page 50.
- `node --test frontend/tests/quizRules.test.js frontend/tests/classLevels.test.js frontend/tests/interactiveAnswers.test.js` passed all 10 tests. A full local Node run lacked installed dependencies and the built service worker. Use the PR workflow for the clean build, full frontend tests and native Rust rotation test.
- The SQL rehearsal checked 72 inserts, zero on repeat, an occupied ID, withdrawal, rollback and unchanged prior rows. The Python comparison found unchanged Daily projections on 28 and 29 December.

## Release checks

Check the local results above and the GitHub workflow. Before any approved production rollout, verify current IDs, existing holds and the actual stored question bank. No database migration is needed.

- Rebuild with the updated catalogue. Use the [existing maintenance procedure](../06-deployment/ENVIRONMENT_SETUP.md#local-demo) with batch `2026-12-28-primary-72`. Take a verified backup and run the read-only check first. Stop on partial installation or conflicting IDs. A clean install should add IDs −1134101 through −1134172 once.
- The intended earliest Daily date is **30 December 2026 UTC**. If installation slips to that date or later, move only this uninstalled batch to a later UTC day and update its evidence and tests together. Prior dates are unchanged.
- Verify 72 active matching rows, then test an unrestricted round and a specific subtopic in each group. Check that the eligible Daily and Mixed pools stay unchanged before the start date. A merge alone cannot activate the questions.
