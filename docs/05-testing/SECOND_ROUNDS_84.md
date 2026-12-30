# Second rounds in seven practice groups

30 December 2026 · [Baseline](https://github.com/AmoakoBarnie/KwizBox/commit/0b9b675af586b82af6317b980eb0e1b66ac8709b) · [Question evidence](SECOND_ROUNDS_84.json) · [Release tests](../../scripts/tests/test_second_rounds_84.py)

## Coverage

Each group had twelve classic questions. The two batches add twelve per group, with three correct choices in each of the four positions. The difficulty columns below count the new questions only.

| Class | Subject | Easy | Medium | Hard | Classic total after both batches |
| --- | --- | ---: | ---: | ---: | ---: |
| Basic 6 | French | 3 | 6 | 3 | 24 |
| JHS 2 | French | 3 | 6 | 3 | 24 |
| JHS 3 | French | 3 | 5 | 4 | 24 |
| JHS 1 | Career Technology | 3 | 6 | 3 | 24 |
| JHS 2 | Career Technology | 2 | 6 | 4 | 24 |
| JHS 2 | Ghanaian Language | 3 | 6 | 3 | 24 |
| JHS 3 | Ghanaian Language | 2 | 6 | 4 | 24 |
| **All seven** | | **19** | **41** | **24** | **168** |

The complete fixture supports two 12-question classic rounds with prior IDs excluded in 71 of 123 groups, up from 64. There are 40 groups with exactly twelve. The remaining shortfall to reach 24 in every group is 543. The seven holds, 35 transfers, all previous questions and all Arabic assignments are unchanged.

## Independent review

Two AI reviewers each answered all 84 questions with independently shuffled options and no keys. Each matched 83 on the first pass. Both identified the same error in item 74 (−1141074). The family’s stated reason supports a deity name. The corrected key and evidence now agree with that explanation. Both reviewers then answered all ten revised items correctly in a fresh shuffle. Matching by full answer text gives 84 of 84 for each final review.

Revisions also clarified who took photographs in a French passage, replaced a repeated colour exercise with classification of an abstract Twi noun, distinguished a fabric test from an earlier folded-card exercise and changed a conjunction question to test the order of two events. Hard questions combine constraints or multiple inferences. Difficulty remains an editorial estimate. Teacher review and formal endorsement are separate.

The screen compared new prompts with each other and 13,645 distinct normalised texts. Sources included the reviewed catalogue, available branch proposals, archived production questions and saved drafts. Repeated numbers, punctuation and wording were checked separately from similar reasoning. No full prompt matched after normalisation or digit masking. A fresh read of all seven target groups matched the twelve predecessor records in each, including answers, explanations and placement. Individual live non-classic records outside these groups were not re-exported. Duplicate checking there and against unseen drafts remains pending.

## Teaching sources

The evidence file gives the indicator, PDF page, comparison ID and skill for each item. Source links point to one-based PDF viewer pages. The questions sample understanding of the listed skills. Reading a conversation or choosing a workshop technique cannot certify speaking or practical performance.

- [Basic 6 French](https://curriculumresources.edu.gh/basic/wp-content/uploads/2026/05/FRENCH-B4-B6.pdf#page=92) and [JHS French](https://curriculumresources.edu.gh/jhs/wp-content/uploads/2026/08/FRENCH-LANGUAGE-JHS1-JHS3-4.pdf#page=89) support short written tasks. [Ghana’s flag](https://gis.gov.gh/wp-content/uploads/2024/02/FACTS-ABOUT-GHANA.pdf#page=1) and [the Curie family](https://guides.loc.gov/feminism-french-women-history/famous/marie-curie) supply the two historical contexts.
- [Career Technology](https://curriculumresources.edu.gh/jhs/wp-content/uploads/2026/08/Career-Technology-JHS1-JHS3.pdf#page=42) covers material properties, components, workshop routines and design decisions. Measurements and placement schedules are original classroom scenarios.
- [Ghanaian Language](https://curriculumresources.edu.gh/jhs/wp-content/uploads/2026/08/GHANAIAN-LANGUAGE-JHS1-JHS3.pdf#page=66) supplies class-specific examples, including the names on page 68. Statements about ceremonies and traditional institutions apply to the accounts in the questions.
- Language checks include [Twi kinship](https://elias.fas.harvard.edu/languages/twi/beginning/6/testing-twi), [abstract nouns](https://learnakan.com/twi-abstract-nouns/), [conjunctions](https://learnakan.com/akan-asante-twi-conjunctions/), [adverbs](https://journalofwestafricanlanguages.org/downloads?catid=88&id=435&m=0&task=download.send#page=3), [directions](https://learnakan.com/directions-in-twi/), [market expressions](https://learnakan.com/twi-phrases-for-buying-and-selling/), [Akan noun plurals](https://ir.ucc.edu.gh/xmlui/bitstream/handle/123456789/6731/Distributed_Morphology_of_Akan-Twi_Plurals.pdf?isAllowed=y&sequence=1#page=2), [Asante tone](https://linguistics.berkeley.edu/bls/previous_proceedings/bls18S.pdf#page=28), [Ewe tone](https://philtypo3.uni-koeln.de/sites/inst_afrika/pdf/BASIC_EWE_2nd_ed.pdf#page=7) and [Mfantse adjective meanings](https://curriculumresources.edu.gh/wp-content/uploads/2026/06/Ghanaian-Languages_English-8.pdf#page=73).

## Release boundary

The batch names are `2026-12-30-french-36` and `2026-12-30-jhs-48`. GitHub records the reviewed content. Deployment and additive installation on the mounted database are separate steps. Daily eligibility begins 2 January 2027 UTC to preserve the January 1 launches. If installation would be late, move the dates of the uninstalled items to a future UTC day and rerun the regression and simulation checks before release. Preserve existing attempts and historical results.
