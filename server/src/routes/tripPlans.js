import { Router } from 'express';
import { db } from '../db/index.js';
import { createTripPlanForConversation, updateTripPlan, formatTripPlanForPrompt } from '../services/tripPlan.js';
import { extractAndStoreFacts } from '../services/memory.js';

export const tripPlansRouter = Router();

const findConversationStmt = db.prepare(`SELECT id FROM conversations WHERE id = ?`);
const findConversationForPlanStmt = db.prepare(
  `SELECT id FROM conversations WHERE trip_plan_id = ? ORDER BY updated_at DESC LIMIT 1`,
);

function triggerFactRefresh(conversationId, plan) {
  extractAndStoreFacts({
    conversationId,
    exchangeText: `Traveler manually edited their trip plan directly in the app. Updated trip plan:\n${formatTripPlanForPrompt(plan)}`,
  }).catch((err) => console.error('Fact extraction (from trip plan save) failed:', err));
}

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

tripPlansRouter.post('/', (req, res) => {
  const { conversationId, ...patch } = req.body || {};
  const convId = parseId(conversationId);

  if (convId === null || !findConversationStmt.get(convId)) {
    return res.status(404).json({ error: 'conversation not found' });
  }

  const plan = createTripPlanForConversation(convId, patch);
  res.status(201).json(plan);

  triggerFactRefresh(convId, plan);
});

tripPlansRouter.patch('/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'invalid trip plan id' });
  }

  const updated = updateTripPlan(id, req.body || {});
  if (!updated) {
    return res.status(404).json({ error: 'trip plan not found' });
  }

  res.json(updated);

  const conversation = findConversationForPlanStmt.get(id);
  if (conversation) {
    triggerFactRefresh(conversation.id, updated);
  }
});
