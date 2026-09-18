import { Router } from 'express';
import { db } from '../db/index.js';
import { getTripPlanForConversation } from '../services/tripPlan.js';

export const conversationsRouter = Router();

const listConversationsStmt = db.prepare(
  `SELECT id, title, updated_at FROM conversations ORDER BY updated_at DESC`,
);
const findConversationStmt = db.prepare(
  `SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?`,
);
const listMessagesStmt = db.prepare(
  `SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id ASC`,
);
const deleteConversationStmt = db.prepare(`DELETE FROM conversations WHERE id = ?`);

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

conversationsRouter.get('/', (req, res) => {
  res.json(listConversationsStmt.all());
});

conversationsRouter.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'invalid conversation id' });
  }

  const conversation = findConversationStmt.get(id);
  if (!conversation) {
    return res.status(404).json({ error: 'conversation not found' });
  }

  res.json({ ...conversation, messages: listMessagesStmt.all(id) });
});

conversationsRouter.get('/:id/trip-plan', (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'invalid conversation id' });
  }

  if (!findConversationStmt.get(id)) {
    return res.status(404).json({ error: 'conversation not found' });
  }

  res.json(getTripPlanForConversation(id));
});

conversationsRouter.delete('/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'invalid conversation id' });
  }

  const info = deleteConversationStmt.run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'conversation not found' });
  }

  res.status(204).end();
});
