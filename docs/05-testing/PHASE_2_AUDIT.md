# Phase 2 educational quality audit

## 1. Two full rounds after the curriculum remap

On 29 December 2026, [the baseline](https://github.com/AmoakoBarnie/KwizBox/commit/7809032e265d0edcb8af16e97a066462685b78f9) already included the [two batches in #110](https://github.com/AmoakoBarnie/KwizBox/pull/110). We checked both against the current teaching map. No question was reinserted.

| Group | New items checked blind | Keys matched | Classic pool after later additions and transfers |
| --- | ---: | ---: | ---: |
| BS4 French | 12 | 12 | 24 |
| BS4 History | 12 | 12 | 24 |
| BS4 Physical Education | 12 | 12 | 25 |
| BS5 French | 12 | 12 | 25 |
| BS5 Physical Education | 12 | 12 | 25 |
| BS6 Physical Education | 12 | 12 | 25 |
| SHS 1 Computing | 57 | 57 | 73 |
| SHS 1 Elective Mathematics | 81 | 81 | 96 |

Three independent AI reviewers recorded their answers before comparing with the keys. Each checked explanations, placement and evidence for one group of items. They found no blocking errors. See the [primary](PRIMARY_72.json) and [SHS](SHS1_138.json) item records. Teacher review and formal approval remain open. The six primary groups have 12 single-question subtopics in the current map. The earlier finding of zero referred to the original assignments.

Of 4,857 reviewed records, 4,850 were mapped and 4,040 were classic questions. Counting every format gives 70 of 123 class–subject combinations at or above 24. Counting only classic questions gives 64. The other 59 need 627 additional classic questions to reach 24 each. A passage, recording or calculation activity cannot fill a gap in a classic round.

Run `cargo test --locked --lib every_two_round -- --nocapture` in `backend-rust`. The test loads a temporary installation, requests 12 questions from each eligible pool and excludes those IDs in a second request. It exercises Free Play and Offline Practice separately. The test protects the eight groups above from dropping below 24. An independent SQLite rehearsal confirmed the 64 pairs and showed that withdrawing one BS4 French item reduces its pool to 23.

This measures capacity with explicit exclusions and all mapped rows active. It does not promise every pair of downloads will differ, or establish which questions are active on Fly. Check the installed IDs, backups, private restore and scheduled Daily dates before any production action. [Test record](TEST_RESULTS.md) · [Production checks](PHASE_1_AUDIT.md#outstanding-production-evidence)
