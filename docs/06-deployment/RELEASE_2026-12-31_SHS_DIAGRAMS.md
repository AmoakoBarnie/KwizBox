# SHS diagrams on KwizBox Live · 31 December 2026

Both sets are available in [online Free Play](https://kwizbox-gh.fly.dev/). [PR #142](https://github.com/AmoakoBarnie/KwizBox/pull/142) added 48 questions with 192 interactive markers across 41 subtopics. Each SHS year gained three questions each in Biology, Chemistry, Geography and Physics and one each in Computing, Economics, General Science and Mathematics.

## What changed at installation

| Year | Free Play before | Free Play after | Added |
| --- | ---: | ---: | ---: |
| SHS 1 | 929 | 945 | 16 |
| SHS 2 | 687 | 703 | 16 |
| SHS 3 | 481 | 497 | 16 |
| Total | 2,097 | 2,145 | 48 |

These figures count the live Mixed pool once per year. The merged source revision contains 5,609 records. The production database also stores older and inactive material. Its question table grew from 10,847 to 10,895 rows at installation.

## Release and recovery evidence

- The [merge](https://github.com/AmoakoBarnie/KwizBox/commit/55433cb429c46c0a06e4fc617a2a3670db42c0e6) and reviewed head `6329f9c` share the same Git tree. All 11 jobs passed on the [pull request](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52914440091) and [main](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52915555599). The artifact checksum, source revision, image layers and both running Rust executables matched the tested image.
- Before deployment, the read-only verification returned integrity OK and zero foreign key violations. The 06:31 UTC standalone SQLite backup was 7,368,704 bytes. Fly also reported a completed volume snapshot at 06:32 UTC. Recovery ran on the original Fly Machine in a private temporary directory because exporting the learner database was blocked. A disposable copy went through the maintenance helper’s restore, schema and integrity checks. All bytes after the 100-byte SQLite header matched. The original backup retained its SHA-256 throughout. No backup or learner records were copied into Git.
- Fly recorded release 70 at 06:38 UTC and confirmed completion on the same Machine in Johannesburg, with the same volume mounted at `/data`. The only Machine configuration changes were the image and deployment metadata. The eight migration files matched the prior release. The deployment used `fly-rust.toml`, `--strategy immediate --ha=false --update-only` and preserved the live rewards setting.
- Both read-only checks reported 24 available IDs. On the restored copy the same release binary added all 48 rows. A normalised text screen found none of the 48 stems or their 44-letter prefixes in the pre-install snapshot and all 48 in the rehearsal. This was an additional screen on the snapshot bytes. It cannot rule out split text, equivalent reasoning or unseen drafts. See the [editorial comparisons](../05-testing/SHS_SCIENCE_24.md) for the repository review.
- At 06:41 UTC the operator invoked `install-reviewed-authored` for [set 1](../05-testing/SHS_DIAGRAMS_24.md) and [set 2](../05-testing/SHS_SCIENCE_24.md) in turn. Each transaction created and validated a separate backup, then inserted 24 rows. The first backup matched the original by SHA-256. The second and the completed post-install snapshot matched the corresponding rehearsals beyond the database header. Integrity remained OK with zero foreign key violations or orphan groups. Temporary rehearsal copies were removed. The volume retained the backups.
- The two installed batch names are `2026-12-30-shs-diagrams-24` and `2026-12-30-shs-science-24`. Do not repeat either insert. No other question batches were installed in this operation.

## Verification in the game

The [SHS 1 Geography maps round](https://kwizbox-gh.fly.dev/quiz?class_level=S1&subject=Geography&topic=Navigating+Our+Environment&sub_topic=Maps%2C+Their+Elements+and+Analyses) was selected through Free Play, **Navigating Our Environment**, then **Maps, Their Elements and Analyses**. The menu offered nine questions, up from seven. The browser restored the page during an initial attempt, which restarted the round. A complete guest round then returned **9/9 correct, 100% accuracy, a streak of 9 and 270 points**. The guest signed out.

Both [route slopes](../../backend/static/questions/shs-05.svg) and [contour patterns](../../backend/static/questions/shs-32.svg) loaded, zoomed and switched to readable marker descriptions. Submit stayed disabled until all four pairs were selected. Each received 4/4 with a worked explanation. Answer review displayed both diagrams and tallies. All 48 diagrams were checked on local mobile viewports and by public asset hash. These two were played end to end on the live site.

## Later public check

At 13:12 UTC the public HTML, service worker, manifest, JavaScript and CSS matched the [later build](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52926757253) for [9f8a12a](https://github.com/AmoakoBarnie/KwizBox/commit/9f8a12a9863319c87c95aba17741de3a8497d58d). The live counts had also increased by 128 Chemistry and 60 Biology questions independently of the diagram installation. With those changes, the SHS Free Play totals were 1,005, 751 and 577. Each exceeded the corresponding pool without interactive formats by exactly the 16 expected diagram questions. All 41 subtopic differences and 48 public SVG digests still matched. Public assets alone do not establish the subsequent server image or Fly release number.

## Historical image references

| Role at the time of this release | SHA-256 |
| --- | --- |
| CI image index | `4af98bdda9330db4fcb5c32f24da61f18ee846d6207deb92d05fc37e499e14c6` |
| v70 Linux amd64 image | `4650224568120fac9d308565c998222ab44dba973f0dc914f2bec9042f81dc74` |
| v69 predecessor | `75dd4b8a601392c99b5e3a4daeeaa2df98d0a999ed7b036e66926d49dbbabae3` |

Check the current Machine, configuration, schema and intervening releases before considering a rollback. These identifiers are historical. A code rollback should preserve the volume and all later learner activity. See the [release runbook](RUST_CUTOVER_RUNBOOK.md).
