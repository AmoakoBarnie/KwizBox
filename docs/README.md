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
