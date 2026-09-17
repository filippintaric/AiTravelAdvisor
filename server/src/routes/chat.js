import { Router } from 'express';
import { db } from '../db/index.js';
import { getChatCompletion } from '../services/llm.js';

export const chatRouter = Router();

const insertConversation = db.prepare(
  `INSERT INTO conversations (title, created_at, updated_at) VALUES (?, ?, ?)`,
);
const touchConversation = db.prepare(`UPDATE conversations SET updated_at = ? WHERE id = ?`);
const findConversation = db.prepare(`SELECT id FROM conversations WHERE id = ?`);
const insertMessage = db.prepare(
  `INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, ?, ?, ?)`,
);
const listMessages = db.prepare(
  `SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id ASC`,
);
const getSystemPrompt = db.prepare(`SELECT system_prompt FROM settings WHERE id = 1`);

function titleFrom(text) {
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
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

  const { system_prompt: systemPrompt } = getSystemPrompt.get();
  const history = listMessages.all(convId);
  const llmMessages = [{ role: 'system', content: systemPrompt }, ...history];

  let replyContent;
  try {
    replyContent = await getChatCompletion(llmMessages);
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
});
