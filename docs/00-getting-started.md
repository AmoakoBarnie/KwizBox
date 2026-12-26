# Working on KwizBox

Read the [operating rules](../AGENTS.md), [project overview](../README.md), [status](../PROJECT_STATUS.md), [handoff](../SESSION_HANDOFF.md) and [technical notes](../brain.md). Check the current branch and any local changes before editing.

## Trace your first quiz

1. [Start the local demo](06-deployment/ENVIRONMENT_SETUP.md#local-demo) with disposable data. Select BS6 English in Free Play.
2. Follow the choice from [PlayModes](../frontend/src/components/PlayModes.jsx) through [quiz setup](../frontend/src/pages/ChooseQuiz.jsx) to the [API client](../frontend/src/api.js).
3. Inspect the [Rust quiz routes](../backend-rust/src/routes/quiz.rs). The server freezes the online pack at issue time. It checks each answer and grades the submitted attempt once.
4. Compare [offline grading](../frontend/src/offlinePractice.js) with [online scoring](../backend-rust/src/scoring.rs). Offline scores stay on the device.
5. Run the [relevant tests](06-deployment/ENVIRONMENT_SETUP.md#tests). Record the commands and results, including any checks you could not run.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Cargo cannot find migrations | Launch the binary from `backend-rust/`. The fresh database loader reads `./migrations`. |
| Rust refuses to start | Check `JWT_SECRET`, port availability and schema errors. The Python admin seeder is a separate startup path. |
| The server is ready but a pack is empty | Check the class code, active matching rows and filters. The local demo contains only B6 English. |
| Login disappears | Use the same localhost origin throughout. Keep `VITE_API_URL` empty for the Vite proxy and keep the local signing key stable during the session. |
| Offline reopening fails | Use a production build served by Rust. Wait for the web shell to be ready and save a pack while connected. Vite development skips worker registration. |

For architecture decisions, release notes and development history, use the [documentation index](README.md).
