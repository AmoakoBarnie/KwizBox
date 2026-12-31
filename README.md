<p align="center">
  <a href="https://kwizbox-gh.fly.dev/"><img src="frontend/public/kwizbox-logo.svg" width="290" alt="KwizBox"></a>
</p>

# Free practice for Ghanaian learners, online and offline

A learner with internet access at school can download a quiz, take it home and check each answer without using more data. **KwizBox** brings short practice rounds to phones from **Primary 4 to Senior High School 3**. Learners can start without registering.

**[Try a Basic 6 maths round](https://kwizbox-gh.fly.dev/choose-quiz?class_level=B6&subject=Mathematics&calculations=true)** · [Open KwizBox](https://kwizbox-gh.fly.dev/) · [Project brief and proposed pilot](docs/01-project-planning/PROJECT_BRIEF.md)

## Try one question here

> Five identical notebooks cost GH₵37.50 in total. At the same rate, how much will 8 cost in cedis?

<details>
<summary>Show the first hint</summary>

Find the cost of one notebook.

</details>

<details>
<summary>Check your answer</summary>

**GH₵60.** One notebook costs GH₵37.50 ÷ 5 = GH₵7.50. Eight cost GH₵7.50 × 8 = GH₵60.

This [Basic 6 question](docs/05-testing/UPGRADE_5_REVIEW.json#L1507) practises proportional reasoning under [indicator B6.1.4.2.3, PDF page 155](https://curriculumresources.edu.gh/basic/wp-content/uploads/2026/05/MATHEMATICS-BASIC-B4-B6.pdf#page=155).

</details>

In the app, choose **Free Play → BS6 → Mathematics**, turn on **Mathematical calculations** and tap **Start quiz**. Questions vary. Open **Working space** to draw your steps, ask for a hint or enter an answer to see the solution. This activity runs online.

## How learners practise

- **When data is limited**, save a text-only pack in [Offline Practice](docs/APP_DOCUMENTATION.md#offline-practice). The same device checks answers and keeps the results locally.
- **When an answer is wrong**, read the explanation and try again. Practice retries leave the first mark intact.
- **When reading or listening**, return to the passage, replay a recording or follow a transcript. Try [Basic 6 English listening](https://kwizbox-gh.fly.dev/choose-quiz?class_level=B6&subject=English&listening=true).
- **For a shared challenge**, play the Daily Challenge or invite a friend to a Live Duel. The [player guide](docs/APP_DOCUMENTATION.md) explains all four modes and their controls.

## What the question bank covers

| School level | Class–subject pairs | Questions mapped to teaching topics |
| --- | ---: | ---: |
| Upper Primary · Primary 4–6 | 30 | 1,595 |
| Junior High School · JHS 1–3 | 36 | 1,674 |
| Senior High School · SHS 1–3 | 57 | 2,393 |
| **9 classes across 28 subjects** | **123** | **5,662** |

The [catalogue](backend-rust/src/reviewed_questions.json) contains **5,669 unique questions**. The [teaching map](backend-rust/src/reviewed_curriculum.json) places 5,662 across 1,069 class-specific subtopics. [Seven are held out](backend-rust/src/curriculum_exceptions.json). Older database totals include a different set of records. What appears in a round depends on the installed questions, mode, date and filters.

The [General Science set](docs/05-testing/SHS_GENERAL_SCIENCE_48.md) brings each SHS year to 24 classic questions and five visual activities in this subject. Three activities use photographs with credits in the answer review.

The [SHS 1 Accounting set](docs/05-testing/SHS1_ACCOUNTING_12.md) brings the reviewed subject pool to 24 multiple-choice questions, enough for two 12-question rounds.

The map references Ghana’s National Council for Curriculum and Assessment (NaCCA) materials. KwizBox is independent. Curriculum references do not imply NaCCA endorsement or teacher approval.

[Reproduce the figures](docs/02-architecture/DATABASE_SCHEMA.md#reviewed-content) · [Explore the question sets](docs/README.md#question-sets-and-review-records) · [Read the privacy policy](https://kwizbox-gh.fly.dev/privacy-policy)

## What funding could test

**Can a learner apply the same idea to a new problem a week later?** A proposed Basic 6 pilot would pair teacher review with a short classroom trial. Learners would practise ratios on phones, including offline, then solve unfamiliar problems without hints. The pilot would report learning, device failures and cost per learner together.

[See the pilot design and measures](docs/01-project-planning/PROJECT_BRIEF.md#proposed-school-pilot) · [Contact the project through KwizBox](https://kwizbox-gh.fly.dev/about)

## Run locally

Use Rust via rustup, Node.js 22.12 or newer, npm and Python 3. Follow the [local demo](docs/06-deployment/ENVIRONMENT_SETUP.md#local-demo) to build Rust and load a temporary Basic 6 English pack. Leave that terminal open. In another terminal, from the repository root, run

```bash
cd frontend
npm ci
npm run dev -- --port 5174 --strictPort
```

Open [localhost:5174](http://localhost:5174) and select **Free Play → BS6 → English Language** with all topics. A fresh database starts empty. The demo uses only repository content.

### Developer resources

The [React client](frontend/src) also runs on [Android through Capacitor](frontend/android). The [Rust service](backend-rust/README.md) uses Axum, SQLx and SQLite. [FastAPI](backend/src) provides the reference for compatibility tests.

```bash
# From the repository root, after installing frontend dependencies
(cd backend-rust && cargo test --locked --all-targets)
(cd frontend && npm run build && node --test tests/*.test.js)
python3 -m unittest discover -s scripts/tests
```

[Documentation](docs/README.md) · [Architecture](docs/02-architecture/SYSTEM_ARCHITECTURE.md) · [Project status](PROJECT_STATUS.md) · [CI runs](https://github.com/AmoakoBarnie/KwizBox/actions/workflows/ci.yml) · [Test results](docs/05-testing/TEST_RESULTS.md) · [Contributing](CONTRIBUTING.md)
