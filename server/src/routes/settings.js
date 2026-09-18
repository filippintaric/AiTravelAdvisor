import { Router } from 'express';
import { db } from '../db/index.js';

export const settingsRouter = Router();

const getSettingsStmt = db.prepare(`SELECT system_prompt, updated_at FROM settings WHERE id = 1`);
const updateSettingsStmt = db.prepare(
  `UPDATE settings SET system_prompt = ?, updated_at = ? WHERE id = 1`,
);

settingsRouter.get('/', (req, res) => {
  const row = getSettingsStmt.get();
  res.json({ systemPrompt: row.system_prompt, updatedAt: row.updated_at });
});

settingsRouter.patch('/', (req, res) => {
  const { systemPrompt } = req.body || {};
  if (typeof systemPrompt !== 'string' || !systemPrompt.trim()) {
    return res.status(400).json({ error: 'systemPrompt is required' });
  }

  const updatedAt = new Date().toISOString();
  updateSettingsStmt.run(systemPrompt, updatedAt);
  res.json({ systemPrompt, updatedAt });
});
