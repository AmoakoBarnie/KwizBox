# KwizBox documentation

Start with the [project overview](../README.md) or [run a local quiz](06-deployment/ENVIRONMENT_SETUP.md#local-demo).

## Find a guide

| I want to… | Read |
| --- | --- |
| Understand the four modes | [Player guide](APP_DOCUMENTATION.md) · [Practice selection and feedback](04-development/ADAPTIVE_PRACTICE.md) |
| Build learner rewards safely | [Reward system roadmap](04-development/REWARD_SYSTEM_ROADMAP.md) |
| Make a first change | [Getting started](00-getting-started.md) · [Contributing](../CONTRIBUTING.md) · [Operating rules](../AGENTS.md) |
| Trace a request | [Modules](04-development/MODULE_DOCUMENTATION.md) · [Architecture](02-architecture/SYSTEM_ARCHITECTURE.md) · [Technology stack](02-architecture/TECHNOLOGY_STACK.md) · [API](02-architecture/API_DOCUMENTATION.md) |
| Understand learner data | [SQLite schema](02-architecture/DATABASE_SCHEMA.md) · [Security](02-architecture/SECURITY_ARCHITECTURE.md) · [Duel chat](07-project-history/decisions/ADR-012-duel-chat.md) |
| Check a requirement or design | [Requirements](01-project-planning/REQUIREMENTS.md) · [Design](03-design) · [Decision records](07-project-history/decisions) |
| Run checks or investigate a failure | [Test commands](06-deployment/ENVIRONMENT_SETUP.md#tests) · [Results](05-testing/TEST_RESULTS.md) · [Bugs](05-testing/BUG_TRACKER.md) |
| Prepare a release | [Deployment](06-deployment/DEPLOYMENT_GUIDE.md) · [Rust runbook](06-deployment/RUST_CUTOVER_RUNBOOK.md) · [Backup and recovery](06-deployment/BACKUP_AND_RECOVERY.md) |
| Resume work | [Status](../PROJECT_STATUS.md) · [Handoff](../SESSION_HANDOFF.md) · [Technical notes](../brain.md) · [Changelog](../CHANGELOG.md) |

## Reading older records

Planning documents describe intent. Dated test results and [release records](06-deployment) describe the revision checked on that date. For current behavior, compare the source, migrations and configuration in the same checkout. For a live release, match the running image to its recorded source and verify the mounted data separately.

The [original MVP notes](https://github.com/AmoakoBarnie/KwizBox/blob/a4f6d861c6bb553155a5d5ecfe6baaf210f47a05/docs/README.md) describe the early Python seed.

## Question sets and review records

The [project brief](01-project-planning/PROJECT_BRIEF.md) follows a single activity from a Ghanaian curriculum indicator to a proposed classroom evaluation. For current totals, use the [catalogue verification commands](02-architecture/DATABASE_SCHEMA.md#reviewed-content). The links below describe individual batches when reviewed.

| Area | Evidence |
| --- | --- |
| Primary and JHS | [Primary additions](05-testing/PRIMARY_72.md) · [JHS additions](05-testing/JHS_432.md) · [Coverage](05-testing/COVERAGE_605.md) · [Second rounds](05-testing/SECOND_ROUNDS_84.md) |
| Senior High | [SHS 1 Computing and Elective Mathematics](05-testing/SHS1_138.md) · [SHS 2](05-testing/SHS2_214.md) · [Chemistry](05-testing/SHS_CHEMISTRY_128.md) · [SHS 1 Biology](05-testing/SHS1_BIOLOGY_76.md) · [SHS 3 Biology](05-testing/SHS3_BIOLOGY_60.md) · [General Science](05-testing/SHS_GENERAL_SCIENCE_48.md) · [SHS 1 Accounting](05-testing/SHS1_ACCOUNTING_12.md) |
| Diagrams | [SHS diagrams](05-testing/SHS_DIAGRAMS_24.md) · [Science and geography](05-testing/SHS_SCIENCE_24.md) · [Matching and labelling](05-testing/UPGRADE_3_REVIEW.json) |
| Free Play | [Blanks and pictures](05-testing/UPGRADE_1_REVIEW.json) · [Multiple answers and ordering](05-testing/UPGRADE_2_REVIEW.json) · [Calculations](05-testing/UPGRADE_5_REVIEW.json) |
| English | [Primary reading](05-testing/UPGRADE_4_REVIEW.json) · [JHS reading](05-testing/JHS_READING_72.json) · [Listening](05-testing/UPGRADE_6_REVIEW.json) |

See the [local setup guide](06-deployment/ENVIRONMENT_SETUP.md) for sample data and the [player guide](APP_DOCUMENTATION.md) for instructions.
