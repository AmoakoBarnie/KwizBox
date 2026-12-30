# SHS Chemistry practice across three years

30 December 2026 · [Previous catalogue](https://github.com/AmoakoBarnie/KwizBox/commit/5d6f2f1098f51d7511561d9ee32b696ba3bfe8ef) · [Question evidence](SHS_CHEMISTRY_128.json) · [Release tests](../../scripts/tests/test_shs_chemistry_128.py)

## What changed for learners

The 128 new multiple-choice questions bring the mapped Chemistry bank from 84 to 212. Each question has four options and an explanation. All 15 class-specific subtopics now support a 12-question round with the full catalogue installed and difficulty unrestricted. Characterisation of Organic Compounds appears for the first time in SHS 1 and SHS 2.

| Year | Subtopic | Before | Added | Total | NaCCA PDF pages |
| --- | --- | ---: | ---: | ---: | --- |
| SHS 1 | Matter and Its Properties | 22 | 12 | 34 | 29–43 |
| SHS 1 | Equilibria | 1 | 11 | 12 | 45–46 |
| SHS 1 | Periodicity | 2 | 10 | 12 | 48 |
| SHS 1 | Bonding | 6 | 6 | 12 | 52–54 |
| SHS 1 | Characterisation of Organic Compounds | 0 | 12 | 12 | 57–58 |
| SHS 1 | Organic Functional Groups | 3 | 9 | 12 | 60 |
| SHS 2 | Matter and Its Properties | 7 | 5 | 12 | 64–67 |
| SHS 2 | Equilibria | 10 | 5 | 15 | 71–75 |
| SHS 2 | Periodicity | 1 | 11 | 12 | 78–81 |
| SHS 2 | Bonding | 3 | 9 | 12 | 83–84 |
| SHS 2 | Characterisation of Organic Compounds | 0 | 12 | 12 | 86 |
| SHS 2 | Organic Functional Groups | 6 | 6 | 12 | 88–91 |
| SHS 3 | Equilibria | 14 | 5 | 19 | 97–105 |
| SHS 3 | Periodicity | 3 | 9 | 12 | 108–109 |
| SHS 3 | Organic Functional Groups | 6 | 6 | 12 | 112–116 |
| **All years** | | **84** | **128** | **212** | |

Teaching placement follows the [curriculum map](../../backend-rust/src/reviewed_curriculum.json). Two existing records retain SHS 2 as their source class. Learners see the solution calculation (36944855) in SHS 1 and the pH calculation (36944475) in SHS 3. Both count once.

## How the questions relate to NaCCA

The [NaCCA Chemistry curriculum](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=23) lists 24 content standards and 81 learning indicators. A learning indicator number can recur under different standards. The evidence therefore pairs each indicator with its parent standard and gives the PDF viewer page counting from the cover.

| Year | Earlier questions | New questions | Total | Standards | Indicators sampled by new questions | Further indicators sampled by earlier examples |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [SHS 1](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=29) | 34 | 60 | 94 | 9 | 26 | 10 |
| [SHS 2](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=64) | 27 | 48 | 75 | 8 | 22 | 7 |
| [SHS 3](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=97) | 23 | 20 | 43 | 7 | 11 | 5 |
| **Total** | **84** | **128** | **212** | **24** | **59** | **22** |

The first 108 places needed to reach 12 in every subtopic left gaps in the content sampled. An additional 20 questions broaden practice in SHS 1 Matter and Its Properties, SHS 2 Equilibria and SHS 3 Equilibria. The evidence identifies one question per remaining indicator from the earlier bank. The items assess concepts, calculations and interpretation of observations. Practical techniques, experiments and presentations still require direct assessment.

- [SHS 1](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=57) covers separation, purity and elemental analysis under Characterisation. [SHS 2](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=86) covers orbital overlap and multiple bonds. The menu uses the same British spelling in both years.
- [PDF page 46](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=46) prints 1.1.1.LI.3 for the third indicator under 1.1.2.CS.1. The evidence retains the printed value and indexes the ion tests as 1.1.2.LI.3.
- [PDF page 115](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf#page=115) prints 3.2.2.LI.2 under 3.3.2.CS.2. The evidence retains that value and indexes synthetic polymers as 3.3.2.LI.2.

## Independent review and checks

Two independent AI reviewers solved the 128 questions with different option orders and no answer keys. Both matched all 128 answers. They also matched all eight questions revised after feedback, including the assumptions behind crystallisation calculations, comparisons of metal ions and the interpretation of electron arrangements. A separate curriculum review verified the final 128 keys, explanations and placements and the 22 earlier examples against the teaching tables. These are editorial checks. They carry no formal endorsement from NaCCA.

The additions contain 23 Easy, 62 Medium and 43 Hard questions. Difficulty is an editorial estimate. All 15 groups contain every difficulty and all four correct-answer positions. Earlier keys remain unchanged. Nine groups have three answers in each position. Across the combined bank the counts are A 49, B 65, C 49 and D 49.

- Prompt screening found no repeated stems within the batch or against 10,064 distinct earlier question texts in repository JSON files, both after normalising punctuation and case and after masking numbers and common names. The comparison covers the baseline in Git. Unpublished drafts and a live database were outside its scope.
- `python3 -B scripts/build_reviewed_topics.py --check` passed. The historical catalogue checks preserve all 5,433 earlier questions, earlier path assignments and 3,214 earlier Daily dates.
- `python3 -B -m unittest discover -s scripts/tests -v` passed 134 tests. The Chemistry tests cover 3,072 answer orders and the 15 mapped rounds. A disposable SQLite database verified 128 inserts, zero changes on retry, collision handling, rollback, withdrawal and preservation of earlier answer counts.
- The 93 targeted Node tests passed across quiz rules, curriculum, classes, practice formats, offline practice, tutoring and rewards. GitHub CI runs the Rust selection tests for each year in Chemistry and Mixed.

## Release handoff

The Git catalogue and the live database are separate. For batch `2026-12-30-shs-chemistry-128`, the release operator should verify a recoverable backup and the active inventory, then follow the [maintenance procedure](../06-deployment/ENVIRONMENT_SETUP.md#local-demo). Check for exactly 128 planned inserts from −1140801 through −1140928 and no occupied IDs. Verify the earlier 84 mapped questions are present before relying on the totals above.

Daily eligibility starts on **1 January 2027 UTC** if installed by 31 December 2026 UTC. For a later installation, move only this batch to a future UTC date and update its evidence and tests together. Confirm the three class counts and check Chemistry and Mixed after installation.
