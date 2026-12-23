# AI Advisor Chatbot

A travel advisor chatbot. It remembers facts about the traveler across conversations, keeps a structured trip plan that both the model and the user can edit, and looks up live weather and exchange rates while chatting.

I built this as a take-home assignment.

![Chat about a trip to Lisbon, with the conversation list on the left and the trip plan on the right](docs/screenshots/chat-and-trip-plan.png)

*Example data: this conversation was written for the screenshot.*

## Features

- **Chat with an AI travel advisor**, with multiple conversations listed in a sidebar.
- **Continuity across conversations:** durable facts about the traveler (e.g. dietary needs, travel companions) are extracted after each exchange and carried into every future conversation.
- **Trip plan panel:** a structured plan (destination, dates, travelers, budget, notes, day-by-day itinerary) that the model updates from the chat and the user can edit directly.
- **Live data tools:** weather (Open-Meteo) and exchange rates (Frankfurter.app). Visa questions are answered with an explicit "verify with the official source" notice, since no reliable free visa API exists.
- **Editable system prompt** on the Settings page.
- **Collapsible side panels**, with the collapsed state remembered per browser.

## Getting started

### Prerequisites

- A container runtime with Docker Compose, for example [Rancher Desktop](https://rancherdesktop.io/), [Podman](https://podman.io/) with `podman compose`, or Docker Engine with the Compose plugin on Linux.
- An [OpenRouter](https://openrouter.ai/) API key. The app calls OpenRouter for all LLM requests. Without a key, the app still starts and the UI loads, but every chat message fails with a clear error.

### Run

From the repository root:

```bash
cp server/.env.example server/.env
```

Open `server/.env` and set your key:

```
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_MODEL=anthropic/claude-sonnet-5
```

Then start the app:

```bash
docker compose up --build
```

Open **http://localhost:3000**.

- `--build` is only needed the first time, or after pulling code changes.
- SQLite data lives in a named volume (`sqlite-data`) and survives restarts. `docker compose down` stops the app and keeps the data; `docker compose down -v` also deletes it.
- `server/.env` is gitignored because it holds your API key.

## Architecture

**Main parts:**

- **Client:** React single-page app built with Vite (`client/`).
- **Server:** Express API (`server/`) with `/api/chat`, `/api/conversations`, `/api/trip-plans` and `/api/settings`.
- **Database:** a single SQLite file with the tables `conversations`, `messages`, `settings`, `traveler_facts` and `trip_plans`.
- **LLM:** OpenRouter (`anthropic/claude-sonnet-5` by default).
- **Tools the model can call:** `get_weather` (Open-Meteo), `get_exchange_rate` (Frankfurter.app) and `get_visa_requirements` (no external call).

In production the server also serves the built client, so everything runs in one container.

### A chat message, end to end

1. The client `POST`s the message to `/api/chat`. The server saves it and resolves or creates the conversation.
2. The server builds the system prompt: the editable base persona (from `settings`), today's date, the active `traveler_facts` and the conversation's current `trip_plan`.
3. That prompt, the last 20 messages of history and the tool schemas go to OpenRouter.
4. If the model calls tools, the server runs them through `callTool()`, which strips arguments outside each tool's schema and caps their length, then feeds the results back until the model produces a final answer.
5. The reply is saved and returned to the client.
6. After the response is sent, two background jobs run: one extracts new `traveler_facts`, the other creates or updates the `trip_plan`.

```mermaid
sequenceDiagram
    participant C as Client (React)
    participant S as Server (/api/chat)
    participant DB as SQLite
    participant OR as OpenRouter (LLM)
    participant T as callTool() → get_weather
    participant OM as Open-Meteo

    C->>S: POST /api/chat<br/>{ message: "What's the weather in Rome?" }
    S->>DB: save user message
    S->>DB: read traveler_facts + trip_plan + recent history
    S->>OR: chat completion (system prompt + history + tool schemas)
    OR-->>S: tool_calls: get_weather({ location: "Rome" })
    S->>T: callTool("get_weather", { location: "Rome" })
    T->>OM: geocode + forecast lookup
    OM-->>T: current conditions
    T-->>S: { temperatureC, conditions, ... }
    S->>OR: tool result appended, request continues
    OR-->>S: final reply text
    S->>DB: save assistant message, touch conversation
    S-->>C: { conversationId, reply }
    Note over S,OR: After the response is already sent
    S->>OR: extractAndStoreFacts (background)
    S->>OR: extractAndApplyTripPlanUpdates (background)
```

### Design notes

- **Traveler facts instead of full history or embeddings.** Facts live in a `traveler_facts` table that is easy to inspect, and corrections are versioned through `superseded_by` rather than overwritten. Facts are kept when the conversation they came from is deleted (`source_conversation_id` is set to `NULL`).
- **Trip plan days stored as JSON.** The `trip_plans` table keeps `days` as a JSON text column, because the model and the UI always read and replace the day list as a whole.
- **Trip plan updates run as a separate LLM call** after the reply, returning a JSON patch, the same way fact extraction works. Updates therefore land shortly after the reply rather than with it.
- **Trip plans can be shared across conversations** in the schema (`conversations.trip_plan_id`), though the UI doesn't expose this yet.
- **Single implicit traveler.** There are no user accounts; one app instance represents one traveler.

## Known limitations

- **System prompt edits may not take effect right away in an ongoing conversation.** The new prompt is used on the next request, but a strongly established pattern in the history (for example, several turns in one language) can outweigh it for a few turns. New conversations pick it up cleanly.
- **Visa answers are never live or authoritative.** The visa tool always returns a "no authoritative source" notice and the model answers from general knowledge.
- **Only the last 20 messages are sent to the model** (`HISTORY_WINDOW` in `server/src/routes/chat.js`). Older details are expected to be captured in `traveler_facts`.
- **No encryption at rest and no PII redaction.** Passport details, dates and companions typed into chat are stored as plaintext in SQLite and sent to OpenRouter. External tools only receive the arguments in their schema (e.g. the weather tool only gets a location).
- **No UI to attach an existing trip plan to another conversation**, so each conversation that produces a plan gets its own.
- **Deleting a conversation keeps its traveler facts**, and the UI doesn't tell the user this.
- **The "Checking the weather…" / "Thinking…" status is a client-side guess** (`guessPendingText` in `App.jsx`), not a backend signal. The trip plan panel refetches immediately and again after 4 seconds, so a later update only shows on the next turn.
- **The day-by-day itinerary is read-only in the UI.** Only the top-level fields can be edited manually.
- **No automated tests.**
- **No retry or backoff on failed tool or LLM calls.** Failures are reported gracefully, but the user has to resend the message.
- **Up to three extra LLM calls per turn** (fact extraction, trip plan extraction, tool calls), which adds cost and latency.
- **Single SQLite file, single Node process, single container**, so no horizontal scaling.
