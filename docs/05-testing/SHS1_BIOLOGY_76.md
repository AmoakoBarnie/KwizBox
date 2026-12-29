# SHS 1 Biology practice

29 December 2026 · [Starting revision](https://github.com/AmoakoBarnie/KwizBox/commit/74dc41d83f70eb78beae0fcf0ac52e7a9d4d76c3) · [Question bank](../../backend-rust/src/reviewed_questions.json) · [Evidence by ID](SHS1_BIOLOGY_76.json)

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

The [NaCCA Biology curriculum](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=25) supports 26 combinations of learning indicator and content standard across 17 Year One standards in this batch. Page numbers count from the PDF cover. Use the standard and indicator together because numbering restarts. Activities include interpreting a fishing record, choosing a fair comparison, following a biological key and comparing transfers of energy in a food chain. Practical skills still require observation or demonstration.

- The [contents page](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=7) calls the Year One cell subtopic Cell Structure and Functions. The [teaching section](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=37) and [standard on the next page](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=38) address movement across membranes. The existing KwizBox teaching path follows that section under [ADR 020](../07-project-history/decisions/ADR-020-nacca-alignment.md).
- Some numbers on PDF pages [38](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=38) and [43](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=43) have an extra leading 1. The evidence preserves the printed codes alongside their normalised forms.
- Additional checks used the [Year One learner material on organisms](https://curriculumresources.edu.gh/wp-content/uploads/2024/12/LM-Biology-section-4-TVersion.pdf), [OpenStax on membrane transport](https://openstax.org/books/biology-2e/pages/5-2-passive-transport) and [UC Agriculture and Natural Resources on digestion](https://anrcatalog.ucanr.edu/pdf/8524.pdf#page=4). Health questions were checked against WHO fact sheets on [malaria](https://www.who.int/news-room/fact-sheets/detail/malaria), [schistosomiasis](https://www.who.int/news-room/fact-sheets/detail/schistosomiasis), [soil-transmitted worms](https://www.who.int/news-room/fact-sheets/detail/soil-transmitted-helminth-infections) and [tapeworm infections](https://www.who.int/news-room/fact-sheets/detail/taeniasis-cysticercosis). School figures used in questions are illustrative.
- Two independent AI reviewers solved all questions with shuffled options and no key. Both matched all answers and rechecked eight edits. These included clarifying pellet size, the interval for zero mass change in potato strips and the distinction between movement and light detection in Euglena. Teacher review remains open.
- Normalised text and a version masking numbers and common names found no duplicates within the batch or against 8,807 distinct earlier question texts in repository JSON files and backups. The nearest matches were checked for overlap.

## Local checks

- `python3 scripts/build_reviewed_topics.py --check` passed. The catalogue now has 4,252 records and 4,245 mapped questions across 699 subtopics. All 4,176 prior records, 4,169 earlier placements, 35 transfers and seven holds are preserved.
- `python3 -m unittest discover -s scripts/tests -v` passed 115 tests. [Batch tests](../../scripts/tests/test_shs1_biology_76.py) cover 1,824 option orders, curriculum pages, the previous 1,957 Daily dates and SHS 1 named and Mixed filters.
- `node --test frontend/tests/{quizRules,classLevels,interactiveAnswers,listening,learning,learningTutor,offlinePractice,pairAnswers,curriculum}.test.js` passed 53 tests.
- In a disposable SQLite database, installation added 76 rows and a retry added zero. The test confirmed an occupied ID was preserved, rolled back that trial, checked all eight subtopic totals, withdrew one row and confirmed a retry kept it inactive. Existing rows and counters were unchanged. The database integrity check passed.

## Release handoff

The Git change leaves live data untouched. Before release, check the actual active inventory, verify a backup and dry-run batch `2026-12-29-shs1-biology-76` using the [maintenance procedure](../06-deployment/ENVIRONMENT_SETUP.md#local-demo). Confirm 76 unused IDs from −1134901 through −1134976. Stop on a partial installation or occupied ID. The existing SQL skips occupied IDs.

The proposed first Daily date is **31 December 2026 UTC**. Keep it strictly after installation day. If installation slips, update this uninstalled batch’s date, evidence and tests together. Leave earlier batches’ dates intact. After installation, check all new active rows and repeat the subtopic and Daily checks against the release inventory.
