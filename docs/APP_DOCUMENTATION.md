# Playing KwizBox

Choose a mode on Home or Play. Class labels run from BS4 to BS9 and SHS 1 to SHS 3. Available subjects depend on the selected class and mode.

## Free Play

Pick a subject and optionally narrow it to a topic. Choose a broad selection for a full round. After each answer, read the explanation when available. If you miss a question, answer two more to unlock an optional retry. A late miss may only appear in the results review.

A retry gives you another chance to recall the answer without changing your mark, streak or XP. Later rounds can draw on your completed answers to revisit difficult material. See [how questions are chosen](04-development/ADAPTIVE_PRACTICE.md).

### Perfect Run and revision

Turn on **Perfect Run goal** to aim for 12 correct answers. A miss lets you keep playing. A shorter round counts as practice, even if you get every answer right. Choose **Try Perfect Run Again** for a new quiz with the same class, subject, topic and subtopic. Some questions may repeat. Choose **Change selection** to try a broader topic.

After any online Free Play round with missed questions, open **Revise mistakes** before refreshing the results page. Answer each question once and read the explanation. Revision accuracy counts only the questions you have tried again. Your original quiz score stays the same.

## Daily Challenge

Choose your class and subject. The day changes at midnight UTC. Compare results with someone using the same selection. Different filters or a change to the available bank can produce different questions. Personal Free Play history does not change the Daily pack.

## Offline Practice

1. While connected, open Offline Practice and download a pack.
2. On the web, wait for the app shell to be ready before closing the app. Android bundles its own shell.
3. Reopen on the same device and browser profile. Choose Offline Practice to play the saved pack.

The device grades answers locally. Offline scores stay off the leaderboard. If browser storage is cleared or evicted, reconnect to restore the shell and download another pack.

## Live Duel

Choose a class and an available subject. Share the six-character code privately with your intended opponent. Codes expire after 24 hours. The room shows progress, while the server calculates the official result from submitted answers. If the questions have changed and the server rejects the code, create a new duel.

Only the host and first other participant can use room chat. A guest can take that seat. Keep personal details out of messages. Mute hides chat on this device for the duel. Messages are temporary and the server can read them. See the [chat rules and limits](07-project-history/decisions/ADR-012-duel-chat.md).

## Progress and accounts

Use a registered account to return to your profile and track progress. Guest play also uses a server session. A guest nickname alone cannot recover that session. Profile shows progress and badges. Leaderboards let players compare scores by class, school or time period.

## Developer references

- [Local setup](06-deployment/ENVIRONMENT_SETUP.md) and [architecture](02-architecture/SYSTEM_ARCHITECTURE.md)
- [API and admin routes](02-architecture/API_DOCUMENTATION.md) and [question coverage](02-architecture/DATABASE_SCHEMA.md#reviewed-content)
- [Historical app notes](https://github.com/AmoakoBarnie/KwizBox/blob/a4f6d861c6bb553155a5d5ecfe6baaf210f47a05/docs/APP_DOCUMENTATION.md) for the earlier Python interface
