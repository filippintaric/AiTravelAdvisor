import { Router } from 'express';
import { db } from '../db/index.js';
import { getChatCompletionWithTools } from '../services/llm.js';
import { getActiveFacts, extractAndStoreFacts } from '../services/memory.js';
import { extractAndApplyTripPlanUpdates } from '../services/tripPlanExtraction.js';
import { getTripPlanForConversation, formatTripPlanForPrompt } from '../services/tripPlan.js';
import { TOOL_SCHEMAS, callTool } from '../services/tools/index.js';

export const chatRouter = Router();

const insertConversation = db.prepare(
  `INSERT INTO conversations (title, created_at, updated_at) VALUES (?, ?, ?)`,
);
const touchConversation = db.prepare(`UPDATE conversations SET updated_at = ? WHERE id = ?`);
const findConversation = db.prepare(`SELECT id FROM conversations WHERE id = ?`);
const insertMessage = db.prepare(
  `INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, ?, ?, ?)`,
);
// Bounds the context sent to the model regardless of how long a conversation
// gets ("travelers may chat extensively"). Recent conversational nuance older
// than this window is lost, but durable details already went through
// extractAndStoreFacts and persist there instead - see services/memory.js.
const HISTORY_WINDOW = 20;
const listRecentMessages = db.prepare(
  `SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?`,
);
const getSystemPrompt = db.prepare(`SELECT system_prompt FROM settings WHERE id = 1`);

function getHistoryForLLM(conversationId) {
  return listRecentMessages.all(conversationId, HISTORY_WINDOW).reverse();
}

function titleFrom(text) {
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

function buildSystemPrompt(basePrompt, conversationId) {
  const activeFacts = getActiveFacts();
  const todayLine = `\n\nToday's date is ${new Date().toISOString().slice(0, 10)}. Use this to resolve relative or partial dates the traveler mentions (e.g. "next month", "June 5") to actual future dates.`;
  const toolsLine = `\n\nYou have tools available for current weather, currency exchange rates, and visa requirements. Call the weather/exchange-rate tools whenever the traveler's question depends on real-time data instead of guessing or relying on outdated knowledge. The visa tool has no live authoritative source - it will tell you so - so always relay its caveat to the traveler and tell them to verify with the destination's embassy or official e-visa portal.`;

  let prompt = basePrompt + todayLine + toolsLine;

  if (activeFacts.length > 0) {
    const factsList = activeFacts.map((f) => `- ${f.fact}`).join('\n');
    prompt += `\n\nWhat you already know about this traveler from earlier conversations:\n${factsList}\n\nUse this naturally when relevant; don't ask the traveler to repeat information you already have.`;
  }

  // Fetched fresh on every request, so edits made directly in the trip-plan
  // panel (not just through chat) are visible right away.
  const plan = getTripPlanForConversation(conversationId);
  prompt += `\n\nCurrent trip plan for this conversation (the traveler can also edit this directly in the app - treat it as ground truth and stay consistent with it):\n${formatTripPlanForPrompt(plan)}`;

  return prompt;
}

chatRouter.post('/', async (req, res) => {
  const { conversationId, message } = req.body || {};
  const text = typeof message === 'string' ? message.trim() : '';

  if (!text) {
    return res.status(400).json({ error: 'message is required' });
  }

  let convId = conversationId;
  if (convId) {
    if (!findConversation.get(convId)) {
      return res.status(404).json({ error: 'conversation not found' });
    }
  } else {
    const now = new Date().toISOString();
    const info = insertConversation.run(titleFrom(text), now, now);
    convId = info.lastInsertRowid;
  }

  insertMessage.run(convId, 'user', text, new Date().toISOString());

  const { system_prompt: basePrompt } = getSystemPrompt.get();
  const systemPrompt = buildSystemPrompt(basePrompt, convId);
  const history = getHistoryForLLM(convId);
  const llmMessages = [{ role: 'system', content: systemPrompt }, ...history];

  let replyContent;
  try {
    replyContent = await getChatCompletionWithTools(llmMessages, TOOL_SCHEMAS, callTool);
  } catch (err) {
    console.error('OpenRouter call failed:', err);
    return res.status(502).json({
      error: 'Failed to get a response from the advisor. Please try again.',
      conversationId: convId,
    });
  }

  const now = new Date().toISOString();
  insertMessage.run(convId, 'assistant', replyContent, now);
  touchConversation.run(now, convId);

  res.json({
    conversationId: convId,
    reply: { role: 'assistant', content: replyContent },
  });

  // Both run after the response is sent; failures here shouldn't affect the chat reply.
  extractAndStoreFacts({
    conversationId: convId,
    exchangeText: `Latest exchange:\nTraveler: ${text}\nAdvisor: ${replyContent}`,
  }).catch((err) => console.error('Fact extraction failed:', err));
  extractAndApplyTripPlanUpdates({ conversationId: convId, userMessage: text, assistantReply: replyContent }).catch(
    (err) => console.error('Trip plan extraction failed:', err),
  );
});
