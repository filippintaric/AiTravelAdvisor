# AI Advisor Chatbot — Filip Pintarić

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
- `server/.env` is intentionally gitignored (it holds your API key). `docker compose up` will still build and start without it, it just won't be able to answer chat messages until the key is added.

## 2. Architecture overview

**Main parts:** a React (Vite) single-page client; an Express server exposing `/api/chat`, `/api/conversations`, `/api/trip-plans`, and `/api/settings`; a single SQLite database (`conversations`, `messages`, `settings`, `traveler_facts`, `trip_plans`); OpenRouter as the LLM provider (`anthropic/claude-sonnet-5`); and three tool integrations the model can call during chat — Open-Meteo (weather), Frankfurter.app (exchange rates), and a visa-requirements tool that makes no external call at all, since no reliable free API exists for it.

**A chat message, end to end:**
1. The client `POST`s the message to `/api/chat`; the server saves it and resolves/creates the conversation.
2. The server builds the system prompt: the editable base persona (from `settings`) + today's date + the active `traveler_facts` + the current `trip_plan` for this conversation.
3. That prompt, plus the last 20 messages of history, goes to OpenRouter along with the three tool schemas.
4. If the model calls one or more tools, the server executes them via `callTool()` (which sanitizes the arguments against each tool's schema before running it), feeds the results back, and the model produces a final answer.
5. The reply is saved and returned to the client.
6. After the response is already sent, two background jobs run against OpenRouter independently: one extracts any new `traveler_facts` from the exchange, the other checks whether the `trip_plan` should be created or updated.

**Continuity** comes from two structured, persisted mechanisms rather than replaying raw chat history: `traveler_facts` (durable facts about the traveler, carried into every future conversation) and the `trip_plan` (a structured plan editable both by the model during chat and directly by the user in the UI).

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

## 3. Key decisions

**Stack: Node.js + Express, React + Vite, SQLite, single Docker container.** 
Considered a heavier stack (Next.js, NestJS, Postgres, Redis) and rejected it as unnecessary 
risk for this timeframe. Every added technology is another way `docker compose up` can fail
on someone else's machine. SQLite specifically avoids a second service in Compose; Node/Express 
and React were chosen for familiarity and because the app's interactivity (conversation switching, 
live-ish panel updates, forms) needed a real client-side framework, not server-side templating.

**Continuity via structured `traveler_facts`, not a rolling summary or embeddings.** 
Considered stuffing full history into every request (blows the context window and cost, directly 
conflicting with "travelers may chat extensively"), a free-text rolling summary (drifts and loses 
detail through repeated re-summarization, hard to debug), and embeddings/RAG (real infrastructure 
for a scale — a handful of conversations per user — that doesn't need it). Went with a `traveler_facts` 
table instead: precise, inspectable (you can see `[3] Traveler is vegetarian` directly in the database), 
and it uses `superseded_by` to version corrections rather than silently overwriting a fact.

**Trip plan: a single `trip_plans` table with `days` as a JSON-text column, not a normalized child table.** 
The alternative, a separate `trip_plan_days` table with one row per day was considered and rejected: the 
LLM and the UI both treat the day list as one coherent unit that gets read and replaced wholesale, so a join 
would add complexity (day-level upsert/delete logic) without a real benefit, at the cost of only being able 
to query individual days with SQL, which nothing in the app needs to do.

**Three live-data tools, with the visa tool deliberately not pretending to be live.**
Open-Meteo (geocoding + forecast) and Frankfurter.app were chosen for weather and exchange rates 
specifically because they're free and require no API key, keeping deployment simple. For visa requirements, 
no reliable free structured API exists; rather than integrate a paid one or fake a lookup, the tool 
always returns an explicit "no authoritative source" notice and instructs the model to answer from 
general knowledge while telling the traveler to verify with the embassy or official e-visa portal — an 
honest design over a confident-sounding wrong one.

**Side-channel extraction for both `traveler_facts` and the trip plan, rather than full tool-calling for the trip plan.** 
Real OpenRouter tool-calling (multi-turn function calls within the main completion) was used for 
the three live-data tools, but updating the trip plan from chat uses a different mechanism: a separate 
LLM call after the reply is sent, which decides whether anything changed and returns a JSON patch. 
This mirrors the pattern already needed for `traveler_facts` and avoids maintaining two different 
integration styles, at the cost of one extra LLM call per turn and updates landing a beat after the 
reply rather than atomically with it.

**Smaller simplicity-over-polish choices, given the timeframe:** 
conversation titles are generated by truncating the first ~60 characters of the first message 
rather than an LLM-generated summary, trading occasionally-awkward titles for zero extra cost or latency; 
the Settings page is a client-side view toggle (plain React state) rather than a dedicated route, 
since adding a router dependency for one extra page wasn't worth it; conversations have no URL-based deep-linking, .
so reopening one after a refresh means picking it from the sidebar again, not visiting a bookmarked URL; 
deleting a conversation uses a two-step inline "✕ → Confirm?" button rather than a native `confirm()`
 dialog or a custom modal (more code for a low-stakes action); and a new conversation only gets a database 
 row on the first real message sent, not the moment "New conversation" is clicked, so changing your mind doesn't 
 leave an empty row behind.

## 4. Ambiguities

**1. Traveler identity with no login/accounts.** 
TASK.md requires "no login or user accounts," but also requires the advisor to know things about "the traveler," 
which implies some notion of identity. Resolved: the whole app instance represents a single implicit traveler, 
no session/account.

**2. Continuity mechanism.** Not specified by TASK.md how the advisor should
bring in what it already knows. Resolved via structured `traveler_facts`.
See Key Decisions.

**3. Trip plan granularity — per-conversation vs. per-traveler.** 
TASK.md states "a traveler usually plans a single trip across several conversations", 
but the first draft schema tied one plan to one conversation (1:1). Resolved before any code was written: 
the schema links trip plans via conversations.trip_plan_id (many-to-one), so a plan CAN be shared across conversations. 
In practice, this is only partially exercised. See Known Limitations for details.

**4. LLM provider.** 
Initially set up to call the Anthropic API directly;
switched mid-project to OpenRouter as the actual integration point (per
TASK.md's explicit requirement), with the underlying model still an Anthropic
one (anthropic/claude-sonnet-5), selected via OpenRouter's live model catalog.

**5. Privacy of sensitive traveler information.** 
TASK.md explicitly flags that passport info, dates, and companions may flow to the model and external tools. 
Considered building encryption at rest or PII redaction — deliberately deferred as out of scope for this 
timeframe (documented in Known Limitations). What was implemented instead: tool schemas already limit what's 
sent to each external service (e.g. the weather tool only ever receives a location, never full
traveler context), and an explicit allowlist/sanitizer was added in callTool() as a defense-in-depth layer. 
It strips any argument outside a tool's declared schema and caps string length, guarding against future 
schema drift or unexpected model behavior, not a known existing leak.

**6. Conversation deletion vs. retained facts.** 
If a conversation is deleted, should facts extracted from it also disappear? 
Resolved: facts are kept. source_conversation_id uses ON DELETE SET NULL 
so the fact outlives its source conversation, consistent with the point of 
the continuity feature (facts are meant to persist beyond any single conversation thread).


## 5. AI usage

I built this project almost entirely with Claude Code, working iteratively
rather than issuing broad one-shot prompts. I started by thinking through a
plan before writing any code, then worked in small, testable steps: for most
non-trivial features (the trip plan schema, the continuity mechanism,
tool-calling), I asked Claude Code to first propose an approach and
alternatives, reviewed the trade-offs myself, and only then had it implement,
followed by testing and a commit before moving to the next piece.

This caught real issues before they became rework. For example, the first
trip-plan schema tied one plan to one conversation; before any code was
written, I noticed this contradicted TASK.md's "a traveler usually plans a
single trip across several conversations" and had the design corrected to link
plans at the traveler level instead. The same review step paid off again at
the end of the project: rather than letting Claude Code write the README from
scratch, I wrote the key decisions and reasoning myself and had Claude Code
cross-check each claim against the actual code and git history. This surfaced
a few inaccuracies I would have otherwise shipped (e.g. a "long conversation
handling" safeguard I described as already built turned out not to be
implemented yet, which I then fixed before writing it up).

Beyond implementation, Claude Code was useful for diagnosis and verification.
One example: investigating why an edited system prompt didn't immediately
override an already-established language pattern in an ongoing conversation.
Another: testing the full Docker setup against a clean checkout. This caught a
missing .env failure that would have broken the submission entirely.

Reasoning effort was scaled to the task. Standard reasoning covered routine,
low-risk changes such as adding an endpoint or writing a commit message.
Extended reasoning was used for tasks where a mistake would be costly or
subtle to catch, for example the final dead-code cleanup pass and the
Dockerfile/docker-compose review before submission.

I didn't use subagents. I considered running a parallel agent to handle CSS
while working on the application logic, but decided against it. The project's
scope was small and largely sequential, so splitting work across agents would
have added coordination overhead without real benefit.

## 6. Known limitations

### Behavioral / LLM

**1. Mid-conversation system prompt edits don't always take effect right away.**
Confirmed by direct testing: the new prompt is used on the very next request
with no caching or restart involved, but the model still weighs it against the
full resent history. A strongly-established pattern (e.g. several turns
already in one language) can outweigh the new instruction for a few more
turns. Works cleanly in a brand-new conversation.

**2. Visa requirement answers are never live or authoritative, by design.** No
reliable free API exists (`services/tools/visaRequirements.js`), so the tool
always returns "no authoritative source" and the model answers from general
knowledge. This caps what the app can guarantee about visa info, regardless of
how the caveat is phrased.

**3. Only the most recent 20 messages are sent to the model per turn**
(`HISTORY_WINDOW` in `routes/chat.js`). The full conversation is still stored
and shown in the UI, but conversational nuance older than that window is
invisible to the model. Durable details are expected to already live in
`traveler_facts` by the time they age out.

### Privacy / security

**4. No encryption at rest and no PII redaction.** Passport details, travel
dates, and companions typed into chat are stored as plaintext in SQLite and
sent as plaintext to OpenRouter. An explicit scope decision, not an
oversight. Beyond the `callTool()` argument sanitizer (see Ambiguities #5),
nothing bounds what reaches the LLM calls themselves.

### UX

**5. Trip plans don't actually span multiple conversations in practice**,
despite the schema supporting it (`conversations.trip_plan_id`). There's no UI
or endpoint to attach an existing plan to a different conversation, so every
conversation that produces a plan gets its own.

**6. Deleting a conversation keeps any `traveler_facts` it produced, as
decided (see Ambiguities #6).** There is no explanatory copy telling the user
this happens. The delete control is a plain two-step confirm with no mention
of retained facts, and this was discussed as something to add but was never
implemented.

**7. The "Checking the weather…" / "Thinking…" status is a client-side
guess**, not a real backend signal (`guessPendingText` in `App.jsx`). The
whole tool-calling loop runs server-side before a single response returns, so
it can be wrong in either direction. Relatedly, the trip-plan panel refetches
immediately and again after a fixed 4-second delay rather than being pushed
an update. A change landing after that window won't show until the next
turn.

**8. The trip plan's day-by-day itinerary is read-only in the UI.** Only the
top-level fields (destination, dates, travelers, budget, notes) are manually
editable. Days can only be created or changed by the model.

### Technical

**9. No automated tests.** Everything was verified manually (curl and live
browser testing) during development rather than via a test suite.

**10. No retry/backoff on a failed tool or LLM call.** A timed-out weather
lookup or an OpenRouter outage fails that turn gracefully (per the error
handling in `services/tools/fetchJson.js` and `routes/chat.js`), but the user
has to manually resend rather than the app retrying.

**11. Up to three extra LLM calls can happen per chat turn, invisibly to the
user:** fact extraction, trip-plan extraction, and any live-data tool calls
inside the main completion. This multiplies token cost and latency beyond
what the typing indicator visibly accounts for.

**12. Single SQLite file, single Node process, single container.** An
intentional tradeoff for this project's scope, but it means no horizontal
scaling and no separation between the app and data tiers if this ever needed
to run for real.

## 7. Beyond the spec (optional)

**Collapsible side panels.** 
The conversation list and trip plan panel can each be hidden independently via a 
small toggle at their edge, with the collapsed state remembered per browser (`localStorage`). 
Not requested, added for screen-space usability.

**Tool-argument sanitizer.** Extra defense-in-depth layered on top of the
required tool-calling, not fixing a discovered leak. See Ambiguities #5 for
what it does and why.

**Hardened live-data failure handling.** 
Beyond just not crashing, the weather/exchange-rate tools use a bounded timeout, distinguish 
"service unreachable" from a real non-2xx answer, and give the model explicit instructions for 
how to communicate a failure to the traveler — verified against real simulated outages.

**Tool-aware "thinking" indicator.** 
A status message ("Checking the weather…", etc.) shown while waiting for a reply, guessed from 
the outgoing message's own wording. TASK.md doesn't ask for any loading-state UI.

**Manual trip-plan edits feed the continuity mechanism too.** 
Editing the trip plan directly in the panel also re-runs fact extraction, not just chat 
exchanges. Connecting two independently-required features in a way that wasn't asked for.
