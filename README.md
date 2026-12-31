# KwizBox

KwizBox is a mobile-first quiz app for Ghanaian learners from Primary 4 through SHS 3. Learners can practise a topic, compare scores with a friend or download a round for later.

[Open KwizBox](https://kwizbox-gh.fly.dev) · [Run locally](docs/06-deployment/ENVIRONMENT_SETUP.md) · [Browse documentation](docs/README.md) · [Check project status](PROJECT_STATUS.md)

## How to play

| Mode | What happens |
| --- | --- |
| Free Play | Pick a class, subject and optional topic. Recent graded answers help select related examples and spaced reviews. |
| Daily Challenge | Players with the same settings and eligible question pool receive the same selection for the UTC day. |
| Offline Practice | Download a pack while connected. The device grades it locally and keeps the result out of official scores. |
| Live Duel | Share a six-character code with a friend. Both players answer the same questions. The server grades submissions and the room shows live progress. |

Rounds default to 12 questions. Free Play and Offline Practice let learners retry a missed question after two more answers. The retry leaves the original mark unchanged. See the [player guide](docs/APP_DOCUMENTATION.md) for offline setup, chat and progress.

## Run locally

Use Rust via rustup, Node.js 22.12 or newer, npm and Python 3. Start in the repository root.

1. Follow the [local demo](docs/06-deployment/ENVIRONMENT_SETUP.md#local-demo) to build the Rust binaries and load a temporary Basic 6 English pack. Keep that terminal open.
2. In a second terminal, start the web app.

   ```bash
   cd frontend
   npm ci
   npm run dev -- --port 5174 --strictPort
   ```

3. Open [localhost:5174](http://localhost:5174). Choose **Free Play → BS6 → English** and leave the topic and difficulty unrestricted.

A new SQLite file starts with an empty schema. The demo uses only reviewed questions from this repository. Keep personal databases, backups and secrets out of Git.

## Reviewed questions

The [catalogue](backend-rust/src/reviewed_questions.json) contains **5,657 questions with unique IDs** across **28 subjects**, **9 class levels** and **123 class–subject combinations**. The [curriculum map](backend-rust/src/reviewed_curriculum.json) maps 5,650 records to 1,069 class-specific subtopics after [seven exclusions](backend-rust/src/curriculum_exceptions.json). Each combination has at least 12 classic questions before live and date filters. The interface displays B4–B9 as BS4–BS9 and S1–S3 as SHS 1–SHS 3.

The [General Science set](docs/05-testing/SHS_GENERAL_SCIENCE_48.md) brings each SHS year to 24 classic questions and five diagrams for this subject. The full reviewed fixture includes 117 diagrams, with 60 for SHS. Actual availability depends on installation, activity and format.

The [first SHS diagram set](docs/05-testing/SHS_DIAGRAMS_24.md) and [science and geography set](docs/05-testing/SHS_SCIENCE_24.md) together contributed 16 online Free Play questions per year with four labelled targets, text descriptions and explanations.

The [primary practice batch](docs/05-testing/PRIMARY_72.md) adds 12 questions each to BS4 and BS5 French, BS4 History, and BS4–BS6 Physical Education. These groups reached 24 each before the following additions.

The [coverage batch](docs/05-testing/COVERAGE_605.md) provides 47 new subject sets and 41 additional examples in existing subjects. Each new set supports a single 12-question round. All three Upper Primary Physical Education sets and BS5 French now have 25 questions each.

The [SHS 1 practice batch](docs/05-testing/SHS1_138.md) brings Computing to 72 questions and Elective Mathematics to 96. Each of the 14 original subtopics had 12 questions. Transferring a CPU question from ICT puts the mapped SHS 1 Computing pool at 73 and Data Storage and Manipulation at 13.

The [SHS Chemistry batch](docs/05-testing/SHS_CHEMISTRY_128.md) adds 128 questions. The three years now have 94, 75 and 43 mapped questions respectively. Each of the 15 class-specific subtopics supports at least one 12-question round before filters.

The [SHS 3 Biology batch](docs/05-testing/SHS3_BIOLOGY_60.md) adds 60 questions, including Diseases and Infections. Each of the seven Year Three subtopics now has 12 questions before filters. The mapped Biology pools across SHS 1–3 contain 288 questions.

The [SHS 1 Biology batch](docs/05-testing/SHS1_BIOLOGY_76.md) adds 76 questions for a total of 96. Each of the eight subtopics now has 12 questions before filters, including the new Living Organisms and Diseases and Infections options.

The [SHS 2 batch](docs/05-testing/SHS2_214.md) brings Computing to 72, Elective Mathematics to 84 and Biology to 108 questions. Each of their 22 subtopics has 12 questions across three difficulty levels before filters.

The [Free Play pilot](docs/APP_DOCUMENTATION.md#fill-in-the-blanks-and-picture-identification) adds 60 reviewed questions across BS4–BS6. [Local setup](docs/06-deployment/ENVIRONMENT_SETUP.md#try-the-60-question-batch) and [review evidence](docs/05-testing/UPGRADE_1_REVIEW.json) are available.

[Interactive Free Play](docs/APP_DOCUMENTATION.md#multiple-answers-and-ordering) adds 45 multiple-answer and 45 ordering questions. Each BS4–BS6 class has ten in each of Mathematics, English and Science. See the [90 review records](docs/05-testing/UPGRADE_2_REVIEW.json) and [local installation](docs/06-deployment/ENVIRONMENT_SETUP.md#try-the-90-question-batch).

[Matching and diagram labelling](docs/APP_DOCUMENTATION.md#matching-and-diagram-labelling) adds 60 matching questions and 30 diagram tasks using 18 original SVGs. Each BS4–BS6 class gets ten items per subject across Mathematics, English and Science. See the [review evidence](docs/05-testing/UPGRADE_3_REVIEW.json) and [local exercise](docs/06-deployment/ENVIRONMENT_SETUP.md#try-matching-and-diagrams).

[Reading comprehension](docs/APP_DOCUMENTATION.md#reading-comprehension) gives each BS4–BS6 English class 20 passages and each JHS 1–3 English class eight passages. Each passage has three questions. See the [JHS curriculum and answer review](docs/05-testing/JHS_READING_72.json) or [try the JHS batch locally](docs/05-testing/JHS_READING_72.md#trying-this-batch).

The [mathematical calculations activity](docs/APP_DOCUMENTATION.md#mathematical-calculations) includes 40 untimed questions for each of BS4, BS5 and BS6. Each includes two hints and a worked solution. See the [120 review records](docs/05-testing/UPGRADE_5_REVIEW.json) and [local demo](docs/06-deployment/ENVIRONMENT_SETUP.md#try-mathematical-calculations).

[Listening practice](docs/APP_DOCUMENTATION.md#listening-practice) includes 60 original recordings with synthetic voices and 120 untimed English questions across BS4–BS6. Play online, replay a clip, type a dictation or read along with a transcript. See the [listening review records](docs/05-testing/UPGRADE_6_REVIEW.json).

Open English listening practice online for [BS4](https://kwizbox-gh.fly.dev/choose-quiz?class_level=B4&subject=English&listening=true) · [BS5](https://kwizbox-gh.fly.dev/choose-quiz?class_level=B5&subject=English&listening=true) · [BS6](https://kwizbox-gh.fly.dev/choose-quiz?class_level=B6&subject=English&listening=true).

The catalogue measures reviewed content in this checkout. A learner can see fewer questions because the database must contain matching active rows. Topic filters, difficulty and Daily eligibility can narrow the selection further. See [how to reproduce the counts](docs/02-architecture/DATABASE_SCHEMA.md#reviewed-content).

## Where to work

| Area | Start here |
| --- | --- |
| Web and Android | [React and Vite](frontend/src), [Capacitor](frontend/android), [offline shell](frontend/build/offlineShellPlugin.js) |
| Gameplay and accounts | [Rust backend](backend-rust/README.md), [API contracts](docs/02-architecture/API_DOCUMENTATION.md), [adaptive practice](docs/04-development/ADAPTIVE_PRACTICE.md) |
| Data | [SQLite migrations](backend-rust/migrations), [schema and content](docs/02-architecture/DATABASE_SCHEMA.md) |
| Mascots | [Source library](models) and [served models](frontend/public/assets/mascots-v2/animated) |
| Python compatibility | [FastAPI reference](backend/src) for parity tests and historical releases |
| Release | [Fly configuration](fly-rust.toml) and [deployment guide](docs/06-deployment/DEPLOYMENT_GUIDE.md) |

The production configuration pairs the built frontend with Rust, Axum, SQLx and persistent SQLite. Check dated release evidence separately from changes merged into `main`.

## Verify changes

Run these commands from the root after installing the frontend dependencies.

```bash
(cd backend-rust && cargo test --locked --all-targets)
(cd frontend && npm run build && node --test tests/*.test.js)
```

See [browser checks](docs/06-deployment/ENVIRONMENT_SETUP.md#tests), [CI](.github/workflows/ci.yml), [recorded results](docs/05-testing/TEST_RESULTS.md) and [contribution guidelines](CONTRIBUTING.md).
