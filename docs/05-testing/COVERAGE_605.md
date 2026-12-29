# Priority subject coverage

This candidate builds on [72fc8cf](https://github.com/AmoakoBarnie/KwizBox/commit/72fc8cf0082305dfe77b0ecb91ab868ba7afb7c0). The [evidence](COVERAGE_605.json) links each new ID to its teaching page and correct option text. The [catalogue](../../backend-rust/src/reviewed_questions.json) contains the full prompts, distractors and explanations. Page numbers use PDF viewer order. See [test results](TEST_RESULTS.md).

| Class | Subjects before | Subjects after | Directory | Questions added | Mapped total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Basic 4 | 7 | 10 | 10 | 38 | 545 |
| Basic 5 | 6 | 10 | 10 | 51 | 531 |
| Basic 6 | 5 | 10 | 10 | 63 | 507 |
| JHS 1 | 5 | 12 | 12 | 96 | 445 |
| JHS 2 | 4 | 12 | 12 | 107 | 376 |
| JHS 3 | 4 | 12 | 12 | 103 | 349 |
| SHS 1 | 15 | 19 | 44 | 50 | 853 |
| SHS 2 | 15 | 19 | 44 | 48 | 687 |
| SHS 3 | 15 | 19 | 46 | 49 | 481 |
| Total | 76 | 123 | 200 | 605 | 4,774 |

The totals count class and subject combinations. The app has 28 distinct subject keys across nine classes. Compare the [primary curriculum](https://nacca.gov.gh/learning-areas-subjects/new-standards-based-curriculum-2019/), [Basic 6](https://curriculumresources.edu.gh/basic/basic6/), [JHS](https://curriculumresources.edu.gh/jhs/jhs3/) and SHS directories for [Year 1](https://curriculumresources.edu.gh/year1/), [Year 2](https://curriculumresources.edu.gh/year2/) and [Year 3](https://curriculumresources.edu.gh/year3/). The primary audit includes French and excludes the withdrawn standalone Our World Our People entry. The SHS list includes specialist options and interventions. Schools offer different combinations.

## What changes

- Upper Primary gains Creative Arts, Ghanaian Language and Religious and Moral Education. Basic 5 and 6 gain History and Basic 6 gains French.
- JHS gains Arabic, Career Technology, Creative Arts and Design, Ghanaian Language, Physical Education and Health, Religious and Moral Education and Social Studies. JHS 2 and 3 also gain French.
- SHS gains Accounting, Business Management, General Science and Core Physical Education and Health. The two business subjects use the Ministry's year-specific books under the Business Studies scope. Existing ICT, Computing, Agricultural Science and both mathematics keys remain distinct.
- Eleven first examples cover Extensive Reading and fitness in Basic 4–6, Basic 5 French preferences, Basic 6 ICT safety, SHS 1 price analysis and atomic physics, and SHS 3 biology and entrepreneurship. Thirty examples cover missing JHS sub-strands across Mathematics, Science, Computing and English.

## Limits and release

Each of the 47 new subject sets has exactly twelve classic questions. A second full round repeats the set. One example in an empty path provides a starting point for practice. It cannot support a full round by itself. The three listening-comprehension examples test listening strategies in text. No written exercise demonstrates physical, oral or practical performance. Ghanaian Language samples use Twi. Arrange local teacher review, particularly for language variants, technical vocabulary and difficulty. References support placement and do not constitute formal NaCCA endorsement. The remaining SHS gaps are 25, 25 and 27 by year.

The batch `2026-12-29-coverage-605` uses IDs −1140001 through −1140605. Keep the seven holds, the 35 approved transfers, existing stored question rows and past sessions intact. No schema or scoring changes are required. Verify the installation against the actual bank and fresh main before publication. Check for pending ID and content overlaps, review backups and run the existing additive installer only with authorisation. Reconcile the candidate with other pending additions before applying it. Historical fingerprints refer to this specific predecessor.

The proposed start for Daily is 1 January 2027 UTC. Install before that date or move the uninstalled batch to a later UTC day and rerun the gate tests and simulation. A Git change alone cannot populate a mounted database. Check the installed counts and both named and Mixed Daily scopes after an approved rollout.
