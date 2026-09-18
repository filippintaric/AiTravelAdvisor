-- A trip plan is its own entity, not owned by a single conversation: several
-- conversations about the same trip can link to one plan (see
-- conversations.trip_plan_id below).
CREATE TABLE IF NOT EXISTS trip_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT,
  destination TEXT,
  start_date TEXT,
  end_date TEXT,
  traveler_count INTEGER,
  budget_amount REAL,
  budget_currency TEXT,
  notes TEXT,
  days TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT,
  trip_plan_id INTEGER REFERENCES trip_plans(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Single editable row holding the advisor's system prompt.
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  system_prompt TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Durable facts about the traveler, extracted from past conversations, used
-- to give the advisor continuity across separate conversations. A fact that
-- gets corrected/replaced is kept (superseded_by set) rather than deleted.
CREATE TABLE IF NOT EXISTS traveler_facts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fact TEXT NOT NULL,
  category TEXT NOT NULL,
  source_conversation_id INTEGER REFERENCES conversations(id) ON DELETE SET NULL,
  superseded_by INTEGER REFERENCES traveler_facts(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
