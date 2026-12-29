# SHS 1 Biology practice

29 December 2026 · [Catalogue baseline](https://github.com/AmoakoBarnie/KwizBox/commit/49ba74f47acd0c08cd4403780865835943960592) · [Question bank](../../backend-rust/src/reviewed_questions.json) · [Evidence by ID](SHS1_BIOLOGY_76.json)

## What changes

The 76 additions bring SHS 1 Biology from 20 questions to 96. Each of the eight subtopics has enough questions for a 12-question round before difficulty, availability and date filters. Living Organisms and Diseases and Infections were missing from the SHS 1 selector.

| Topic | Subtopic | Before | Added | Total |
| --- | --- | ---: | ---: | ---: |
| Exploring Biology in Society | Biology as the Science of Life | 4 | 8 | 12 |
| Exploring Biology in Society | Biology and Entrepreneurship | 2 | 10 | 12 |
| Life in the Fundamental Unit | Movement of Substances in Living Organisms | 3 | 9 | 12 |
| Diversity of Living Things and their Environment | Living Organisms | 0 | 12 | 12 |
| Diversity of Living Things and their Environment | Ecology | 6 | 6 | 12 |
| Diversity of Living Things and their Environment | Diseases and Infections | 0 | 12 | 12 |
| Systems of Life | Mammalian Systems | 2 | 10 | 12 |
| Systems of Life | Plant Systems | 3 | 9 | 12 |

Each question has four choices and an explanation. The additions include 13 Easy, 39 Medium and 24 Hard questions. All eight subtopics have all three difficulty levels. The complete set of 96 has 28 Easy, 44 Medium and 24 Hard questions, with 24 correct answers in each position. Twelve of the 20 original questions used B. Their keys remain unchanged.

## Curriculum and editorial review

The [NaCCA Biology curriculum](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=25) supports 26 combinations of learning indicator and content standard across 17 Year One standards in this batch. Page numbers count from the PDF cover. Use the standard and indicator together because numbering restarts. Activities include interpreting a fishing record, choosing a fair comparison, following a biological key and comparing transfers of energy in a food chain. Two existing Ecology questions (36944624 and 36944876) address [ecological terms on page 50](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=50). Together the 96 questions sample all 27 Year One standard and indicator pairs. Practical skills still require observation or demonstration. Curriculum references do not imply formal NaCCA endorsement.

- The [contents page](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=7) calls the Year One cell subtopic Cell Structure and Functions. The [teaching section](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=37) and [standard on the next page](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=38) address movement across membranes. The existing KwizBox teaching path follows that section under [ADR 020](../07-project-history/decisions/ADR-020-nacca-alignment.md).
- Some numbers on PDF pages [38](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=38) and [43](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=43) have an extra leading 1. The evidence preserves the printed codes alongside their normalised forms.
- Additional checks used the [Year One learner material on transport](https://curriculumresources.edu.gh/wp-content/uploads/2025/04/LM-Biology-section-3-LVersion.pdf#page=7), [material on organisms](https://curriculumresources.edu.gh/wp-content/uploads/2024/12/LM-Biology-section-4-TVersion.pdf), [OpenStax on membrane transport](https://openstax.org/books/biology-2e/pages/5-2-passive-transport) and [UC Agriculture and Natural Resources on digestion](https://anrcatalog.ucanr.edu/pdf/8524.pdf#page=4). Health questions were checked against [CDC guidance on hookworm](https://www.cdc.gov/sth/about/hookworm.html) and WHO fact sheets on [malaria](https://www.who.int/news-room/fact-sheets/detail/malaria), [schistosomiasis](https://www.who.int/news-room/fact-sheets/detail/schistosomiasis), [soil-transmitted worms](https://www.who.int/news-room/fact-sheets/detail/soil-transmitted-helminth-infections) and [tapeworm infections](https://www.who.int/news-room/fact-sheets/detail/taeniasis-cysticercosis). School figures used in questions are illustrative.
- Two independent AI reviewers solved the 76 questions with different option orders and no key. Both matched all answers. They also checked nine edited items with reshuffled options. The edits clarified survival rates, diffusion, membrane selectivity, lagoon conditions and competition, improved the alternatives for hookworm and germination, and explained the malaria and plant growth comparisons. A teacher has yet to review the questions.
- Normalised prompts and a second comparison masking numbers and common names found no repeats within the batch or against 9,412 distinct earlier question texts. The closest earlier item describes a scent spreading in air. The new diffusion question concerns movement across a cell membrane.

## Verification

The combined catalogue has 4,857 unique IDs and 4,850 mapped questions across 1,066 class-specific subtopics. All 4,781 previous records, 4,774 previous placements and 2,562 earlier Daily dates are unchanged. The 35 transfers and seven exclusions remain in effect.

The [batch tests](../../scripts/tests/test_shs1_biology_76.py) check the curriculum pages, all 1,824 option orders and both installation orders with the [605-question expansion](COVERAGE_605.md). The following results use the code from [ced1dcf](https://github.com/AmoakoBarnie/KwizBox/commit/ced1dcf38f63a432355c080ad553a3ff6fea24d9) with this batch.

- `python3 -B scripts/build_reviewed_topics.py --check` passed.
- `python3 -B -m unittest discover -s scripts/tests -v` passed 120 tests. Disposable SQLite verified 76 inserts, zero extra rows on repeating the raw SQL, withdrawal, collision rollback and unchanged counters. Installing the two batches in either order gave the same 681 records.
- `node --test frontend/tests/{quizRules,classLevels,interactiveAnswers,listening,learning,learningTutor,offlinePractice,pairAnswers,curriculum,reading,calculations,perfectRun,rewards}.test.js` passed 84 tests. A wider local run lacked the built worker at `frontend/dist/sw.js`. The [GitHub workflow](../../.github/workflows/ci.yml) builds the worker before the full frontend suite and runs the [Rust Daily checks](../../backend-rust/src/routes/quiz/rotation/tests.rs).

## Release handoff

A merge leaves the live database unchanged. Check the actual active inventory and verify a recoverable backup. Use the [maintenance procedure](../06-deployment/ENVIRONMENT_SETUP.md#local-demo) with batch `2026-12-29-shs1-biology-76`. The read-only check should plan 76 inserts for IDs −1134901 through −1134976. The [maintenance tool](../../backend-rust/src/bin/db_maintenance.rs) refuses occupied IDs and rolls back partial writes. Stop and reconcile any discrepancy.

Keep the first Daily eligibility date of **31 December 2026 UTC** strictly after installation day. For a later installation, move the uninstalled batch to a future UTC day and update its evidence and tests together. Preserve all earlier dates, including 1 January 2027 for the 605-question expansion. After installation, verify all 76 active records, the eight subtopic counts and both Biology and Mixed daily selections.
