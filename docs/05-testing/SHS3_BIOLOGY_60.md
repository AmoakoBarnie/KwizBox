# SHS 3 Biology practice

30 December 2026 · [Baseline](https://github.com/AmoakoBarnie/KwizBox/commit/42f0a463b95d59a78b5fca49c8054f99e2c87a7a) · [Questions](../../backend-rust/src/reviewed_questions.json) · [Evidence for all 84 placements](SHS3_BIOLOGY_60.json)

## Learner coverage

The 60 new multiple-choice questions include explanations and four options each. Together with the previous 24 questions, they provide a 12-question round in each Year Three subtopic before availability, date and difficulty filters. Diseases and Infections is new to the SHS 3 Biology menu.

| Subtopic | Previous | Added | Total | NaCCA PDF pages |
| --- | ---: | ---: | ---: | --- |
| Biology and Entrepreneurship | 1 | 11 | 12 | 91–92 |
| Cell Structure and Functions | 8 | 4 | 12 | 98–103 |
| Living Organisms | 3 | 9 | 12 | 106 |
| Ecology | 3 | 9 | 12 | 109–110 |
| Diseases and Infections | 0 | 12 | 12 | 112 |
| Mammalian Systems | 7 | 5 | 12 | 115–116 |
| Plant Systems | 2 | 10 | 12 | 119–120 |
| **Total** | **24** | **60** | **84** | |

There are 12 Easy, 29 Medium and 19 Hard additions. The 84 questions include 23 Easy, 42 Medium and 19 Hard items. Within each subtopic each answer position occurs three times, including the earlier keys. The 85 source records labelled S3 Biology include one [existing transfer](../../backend-rust/src/curriculum_exceptions.json) to B9 Science, ID 36944457. The teaching map counts that question only in B9. Across the three SHS years the Biology pools now contain 96, 108 and 84 questions respectively.

## Curriculum audit

The [Year Three teaching tables](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=90) are the source for each ID, as specified in [ADR 020](../07-project-history/decisions/ADR-020-nacca-alignment.md). Page numbers count from the PDF cover. Learning indicator numbers restart under different content standards, so the audit counts each distinct pair once.

- The 60 additions sample 23 pairs across 11 standards. The combined bank samples 26 pairs across 12 standards. Existing questions address the remaining three pairs on Mendelian inheritance, variation and cell division. Examples include IDs 36945860, −1100156 and 36944454 respectively.
- The [summary](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=23) prints 13 standards and 29 indicators. Its Year Three rows add to 12 and 27. The Plant Systems row counts four indicators, while [pages 119–120](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=119) specify three. The audit uses the indicators actually described in the teaching tables.
- [Pages 100–101](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=100) repeat the variation table. The second indicator under 3.2.1.CS.3 is printed as 3.2.2.LI.2. The evidence preserves this alongside 3.2.1.LI.2. For genetics the code on [page 98](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=98) follows the teaching standard despite the different outcome prefix on page 94. The frog life cycle is named in the standard and project example on [page 106](https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf#page=106).
- One independent AI review examined each placement and explanation. Two other AI reviewers answered independently with shuffled options and no keys. Both matched all 60 answers. Review led to changes including the role of microbes in mineral recovery and the effects of fish spoilage on livelihoods. Both reviewers also solved four final revisions, on erosion, interpreting influenza evidence, livestock vaccination coverage and fruit set. The curriculum reviewer rechecked those four.
- The screening compared the new prompts with one another and 9,488 distinct earlier texts in the repository. Normalising case and punctuation and then masking numbers and common names found no repeats. Review of the closest matches led to new scenarios on replacing hens and preventing erosion.
- Difficulty is an editorial estimate. Multiple-choice answers sample understanding. They cannot verify fieldwork, practical technique, drawing or presentation skills. Teacher review remains open. These references do not imply formal NaCCA approval.

## Checks on subject matter

The numerical examples are illustrative. In particular the vaccination target is a condition in a classroom problem. The Buruli ulcer item preserves uncertainty about transmission in Ghana.

- Food, minerals and animals draw on [FAO on kenkey](https://www.fao.org/4/x2184e/x2184e07.htm), [the Center for Dairy Research](https://cdr.wisc.edu/yogurt-monograph-production), [Geoscience Australia](https://www.ga.gov.au/education/minerals-energy/australian-mineral-facts/gold) and [FAO on Nile tilapia](https://www.fao.org/fishery/docs/DOCUMENT/aquaculture/CulturedSpecies/file/en/en_niletilapia.htm).
- Human health references include [WHO on influenza](https://www.who.int/news-room/fact-sheets/detail/influenza-%28seasonal%29%EF%BB%BF), [ventilation](https://www.who.int/news-room/questions-and-answers/item/coronavirus-disease-COVID-19-ventilation-and-air-conditioning), [mpox](https://www.who.int/news-room/questions-and-answers/item/mpox), [Buruli ulcer](https://www.who.int/news-room/fact-sheets/detail/buruli-ulcer-%28mycobacterium-ulcerans-infection%29), [Ebola](https://www.who.int/news-room/questions-and-answers/item/ebola-disease) and [NHS blood group information](https://www.nhs.uk/tests-and-treatments/blood-groups/).
- Plant and livestock questions use [FAO on cassava](https://www.fao.org/4/i3447e/i3447e.pdf#page=121), [University of Minnesota Extension](https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-problems/tomato-leaf-spot-diseases), [Ghana COCOBOD](https://cocobod.gh/subsidiaries-and-divisions/cocoa-health-and-extension-division), [WHO on rabies](https://www.who.int/news-room/fact-sheets/detail/rabies) and [FAO on a northern Ghana livestock vaccination campaign](https://www.fao.org/africa/news-stories/news-detail/small-ruminants-vaccinated-in-northern-ghana-under-eu-food-security-response-project/en).

## Verification

The full fixture has 4,917 distinct question IDs, 4,910 mapped entries, 4,100 classic questions and 1,067 class-specific subtopics. The seven exclusions and 35 transfers remain in place. The [historical checks](../../scripts/tests/test_coverage_605.py) reconstruct the preceding map and verify the digests of all 4,857 previous records, the 4,850 placements and 2,638 earlier Daily dates.

- `python3 -B scripts/build_reviewed_topics.py --check` passed.
- `python3 -B -m unittest discover -s scripts/tests -v` passed 125 tests. The [batch tests](../../scripts/tests/test_shs3_biology_60.py) check all 1,440 answer permutations and use disposable SQLite to check installation, an occupied ID, rollback, withdrawal and preservation of previous counters. Installing this batch and the 605-question expansion in either order produced the same 84 Biology records. Repeating the raw SQL inserted zero extra rows.
- `node --test frontend/tests/{quizRules,classLevels,interactiveAnswers,listening,learning,learningTutor,offlinePractice,pairAnswers,curriculum,reading,calculations,perfectRun,rewards}.test.js` passed 84 tests. The [GitHub workflow](../../.github/workflows/ci.yml) builds the frontend and runs the [Rust tests](../../backend-rust/src/routes/quiz/rotation/tests.rs), including checks on Biology and Mixed Daily selection.

## Release handoff

Merging changes the catalogue in Git. An operator must separately check the active inventory, verify a recoverable backup and follow the [maintenance procedure](../06-deployment/ENVIRONMENT_SETUP.md#local-demo) for batch `2026-12-30-shs3-biology-60`. A dry run should plan 60 inserts for IDs −1140701 through −1140760. Stop if the count differs. The [maintenance tool](../../backend-rust/src/bin/db_maintenance.rs) refuses occupied IDs.

Keep **1 January 2027 UTC** as the first Daily date only if the batch is installed by 31 December 2026 UTC. If installing later, move the new batch to a future UTC date and update the evidence and tests together. Preserve earlier schedules. One existing entrepreneurship question, ID −1140575, comes from [the 605-question expansion](COVERAGE_605.md). Verify that it and the other earlier questions are active before expecting seven full rounds. Confirm all 60 additions, the seven counts and the Biology and Mixed Daily selections after installation.
