# AI Advisor Chatbot — <your name>

> Replace this file's placeholder sections with your own content as you work.
> These seven sections are required (the last one optional) — see TASK.md for details.

## 1. Setup & run

**Prerequisites:**
- Docker and Docker Compose (Docker Desktop on Windows/macOS, or Docker Engine + the Compose plugin on Linux).
- An [OpenRouter](https://openrouter.ai/) API key. Free to create; the app calls OpenRouter (not Anthropic directly) for all LLM requests. Without a key, the app still starts and the UI loads, but every chat message will fail with a clear error.

**Steps, from the repository root:**

```bash
cp server/.env.example server/.env
```

Open `server/.env` and set `OPENROUTER_API_KEY` to your key:

```
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_MODEL=anthropic/claude-sonnet-5
```

Then start everything with a single command:

```bash
docker compose up --build
```

Open **http://localhost:3000**.

**Notes:**
- `--build` is only needed the first time (or after pulling code changes); plain `docker compose up` is enough afterwards.
- SQLite data lives in a named Docker volume (`sqlite-data`) and survives restarts. To stop the app: `docker compose down` (keeps data). To reset all data: `docker compose down -v`.
- `server/.env` is intentionally gitignored (it holds your API key) — `docker compose up` will still build and start without it, it just won't be able to answer chat messages until the key is added.

## 2. Architecture overview

<!-- The main parts of your app and how they fit together. A diagram is welcome but not required. -->

## 3. Key decisions

<!-- What you chose for the important open questions (e.g. how conversations are
stored, how the bot's behavior is managed) and what alternatives you considered. -->

## 4. Ambiguities

<!-- Anything in the requirements that was unclear or seemed to pull in different
directions, and the call you made. -->

## 5. AI usage

<!-- How you used Claude Code while building: which techniques (planning, subagents,
anything beyond plain chatting), where, and why. -->

## 6. Known limitations

<!-- What doesn't work well, wasn't handled, or would need attention before real use.
Every project has these; we want to see that you know yours. -->

## 7. Beyond the spec (optional)

<!-- Anything you built beyond the requirements. -->
