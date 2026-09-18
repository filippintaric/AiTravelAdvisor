import { db } from '../db/index.js';
import { getChatCompletion } from './llm.js';

const VALID_CATEGORIES = new Set([
  'preference',
  'constraint',
  'personal_detail',
  'companion',
  'history',
]);

const listActiveFactsStmt = db.prepare(
  `SELECT id, fact, category FROM traveler_facts WHERE superseded_by IS NULL ORDER BY updated_at DESC LIMIT 40`,
);
const insertFactStmt = db.prepare(
  `INSERT INTO traveler_facts (fact, category, source_conversation_id, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?)`,
);
const supersedeFactStmt = db.prepare(
  `UPDATE traveler_facts SET superseded_by = ? WHERE id = ? AND superseded_by IS NULL`,
);

const EXTRACTION_SYSTEM_PROMPT = `You are a data-extraction assistant working behind the scenes for a travel advisor chatbot. Given a record of what just happened - either a chat exchange between the traveler and the advisor, or the traveler manually editing their trip plan in the app - plus a list of facts already known about this traveler, extract any new or updated durable facts worth remembering for future, separate conversations: stable preferences, constraints (budget, dietary, mobility), personal details, travel companions, and past or planned trips. Ignore small talk, one-off logistics, and anything not useful beyond this exchange.

Respond with ONLY a JSON array, no prose, no markdown code fences. Each element must look like:
{ "fact": string (a short standalone sentence), "category": one of "preference" | "constraint" | "personal_detail" | "companion" | "history", "updates": number or null (the id of an existing known fact this corrects/replaces, if any) }
If there is nothing new or noteworthy, respond with [].`;

export function getActiveFacts() {
  return listActiveFactsStmt.all();
}

function formatKnownFacts(activeFacts) {
  if (activeFacts.length === 0) return '(none yet)';
  return activeFacts.map((f) => `[${f.id}] ${f.fact}`).join('\n');
}

function parseFactsResponse(content) {
  const match = content.match(/\[[\s\S]*\]/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[0]);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Runs a small side-channel LLM call to pull durable facts out of one
// chat exchange or manual trip-plan edit, and merge them into
// traveler_facts. Meant to be fired without awaiting from the caller, so it
// never adds latency to the chat reply or the save response.
export async function extractAndStoreFacts({ conversationId, exchangeText }) {
  const activeFacts = getActiveFacts();

  const extractionMessages = [
    { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Known facts:\n${formatKnownFacts(activeFacts)}\n\n${exchangeText}`,
    },
  ];

  const raw = await getChatCompletion(extractionMessages);
  const facts = parseFactsResponse(raw);
  const now = new Date().toISOString();

  for (const item of facts) {
    if (!item || typeof item.fact !== 'string' || !item.fact.trim()) continue;
    const category = VALID_CATEGORIES.has(item.category) ? item.category : 'preference';

    const info = insertFactStmt.run(item.fact.trim(), category, conversationId, now, now);

    const updatesId = Number(item.updates);
    if (Number.isInteger(updatesId) && activeFacts.some((f) => f.id === updatesId)) {
      supersedeFactStmt.run(info.lastInsertRowid, updatesId);
    }
  }
}
