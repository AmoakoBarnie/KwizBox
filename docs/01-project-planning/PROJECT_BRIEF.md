# KwizBox | Practice beyond the classroom

**A free quiz app for Ghanaian learners from Primary 4 to Senior High School 3.** An independent developer maintains KwizBox. The web app is available now. A school pilot is proposed.

[Try the app](https://kwizbox-gh.fly.dev/) · [See a worked example](../../README.md#try-one-question-here) · [Talk to the project](https://kwizbox-gh.fly.dev/about)

## The problem to solve

A learner has a connection now, a phone to use later and a topic that still needs practice. If each question requires a connection, revision stops when the data runs out. If the learner only sees a mark, it can be hard to work out what went wrong.

KwizBox lets a learner download a set while connected, answer without a network and read the explanations on the same device. Low-data mode offers text-only packs. An online round can go further with worked calculations, diagrams, listening or highlighted evidence from a passage.

## Follow one learning goal

Ghana’s [Basic 6 mathematics curriculum, PDF page 155](https://curriculumresources.edu.gh/basic/wp-content/uploads/2026/05/MATHEMATICS-BASIC-B4-B6.pdf#page=155) asks learners to use different strategies to solve proportional reasoning problems. In [one KwizBox example](../../README.md#try-one-question-here), a learner knows what five notebooks cost and needs the price of eight.

A first hint asks for the price of one. A second suggests dividing by five and multiplying by eight. The worked solution connects each operation to a quantity. A teacher can then change both the goods and the numbers to see whether the learner can use the method again.

| What a reviewer can check | Evidence |
| --- | --- |
| Open a quiz without registering | [Basic 6 Mathematics](https://kwizbox-gh.fly.dev/choose-quiz?class_level=B6&subject=Mathematics&calculations=true) → **Start quiz**. The first problem varies. |
| Trace the example to its source | Find item `-1133901` in the [calculation review](../05-testing/UPGRADE_5_REVIEW.json#L1507) and [teaching map](../../backend-rust/src/reviewed_curriculum.json). The indicator is `B6.1.4.2.3`. |
| Check offline access | [Save a pack](../APP_DOCUMENTATION.md#offline-practice), wait for readiness, disconnect and reopen in the same browser. The specialised calculation activity requires internet. |
| Inspect content quality | [Mapping rules](../07-project-history/decisions/ADR-020-nacca-alignment.md), [held and transferred questions](../../backend-rust/src/curriculum_exceptions.json), [review evidence](../README.md#question-sets-and-review-records) and [automated checks](../../scripts/tests/test_nacca_alignment.py). |

The catalogue describes available **content**. Some batches have independent AI answer checks. Qualified teachers would still need to assess classroom fit. The catalogue counts establish neither adoption nor learning gains. No pilot results or formal endorsement are claimed.

## Proposed school pilot

**Can Basic 6 learners apply proportional reasoning to a new situation one week after practice?**

A four-week feasibility study would start with one topic. A participating school, a teacher lead, permission arrangements and a costed budget would need to be agreed before recruitment.

| When | What the pilot would do | What funding would cover |
| --- | --- | --- |
| Week 1 | Teachers check the wording, answers and curriculum placement. Select suitable offline questions and reserve two equivalent sets of unseen problems. | Teacher review time and corrections |
| Week 2 | Give a short, unaided baseline task. Help learners save a pack, disconnect and reopen it on the phones they can access. | Classroom setup, connectivity and shared device access |
| Week 3 | Run short practice sessions with explanations. Record where learners get stuck and why a download or restart fails. | Facilitation, device testing and accessibility fixes |
| Week 4 | After a week without further practice on the topic, use the second set without hints. Ask teachers which explanations need changing. | Assessment, analysis and a plain-language report |

### What would count as progress

- **Learning.** Compare each learner’s percentage correct on the two unseen tasks. Report the average change in percentage points, number of matched pairs and missing follow-ups. Change in one group alone cannot establish causation.
- **Access.** Report successful offline restarts and completed packs out of all attempts. Record device and connection barriers, including learners unable to start. Use a teacher tally because offline results stay on the device.
- **Quality and cost.** Report questions accepted, revised or held by teachers. Divide actual pilot spending by the number of learners completing both assessments and show one-time costs separately.

Use school and guardian permission and learner assent. Offer a paper alternative. Keep the matching key with the school, agree on deletion dates before collection and share only aggregate results that protect small groups. Keep names, scores, screenshots of learners and account details out of public reports. See the [app privacy policy](https://kwizbox-gh.fly.dev/privacy-policy).

The decision after the pilot would be whether to improve the explanations, address phone access or test a larger comparison with another class. Teachers would receive a summary of findings and the revised practice set.

## Delivery and continuity

The [web client and Android project](../02-architecture/SYSTEM_ARCHITECTURE.md) share one interface. The hosted configuration uses Rust and SQLite. The [Android builds on GitHub](https://github.com/AmoakoBarnie/KwizBox/releases) are test releases. [CI](https://github.com/AmoakoBarnie/KwizBox/actions/workflows/ci.yml) checks changes separately from live installation.

Keeping practice free requires a plan for hosting, support and ongoing teacher review. The pilot would record these recurring costs separately so a school or funder can judge the cost of extending the work to another class.

[Back to KwizBox](../../README.md) · [Review the catalogue counts](../02-architecture/DATABASE_SCHEMA.md#reviewed-content)
