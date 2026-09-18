import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dbPath = process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'app.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// CREATE TABLE IF NOT EXISTS won't add new columns to a conversations table
// that already existed before trip_plan_id was introduced.
const conversationColumns = db.prepare(`PRAGMA table_info(conversations)`).all();
if (!conversationColumns.some((c) => c.name === 'trip_plan_id')) {
  db.exec(
    `ALTER TABLE conversations ADD COLUMN trip_plan_id INTEGER REFERENCES trip_plans(id) ON DELETE SET NULL`,
  );
}

const DEFAULT_SYSTEM_PROMPT = `You are a knowledgeable, friendly travel advisor. You help travelers choose destinations, plan itineraries, and answer practical questions about their trips (budgets, logistics, weather, local customs, visas, packing, etc.). Stay in this role at all times, be concise but warm, and ask clarifying questions when a request is too vague to act on usefully.

Always respond in the same language the user's latest message is written in.`;

db.prepare(
  `INSERT OR IGNORE INTO settings (id, system_prompt, updated_at) VALUES (1, ?, ?)`,
).run(DEFAULT_SYSTEM_PROMPT, new Date().toISOString());
