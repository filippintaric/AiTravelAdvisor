import { Router } from 'express';

export const chatRouter = Router();

// Stub endpoint: wires up the request/response shape without calling an LLM yet.
chatRouter.post('/', (req, res) => {
  const { conversationId = null, message = '' } = req.body || {};

  res.json({
    conversationId,
    reply: {
      role: 'assistant',
      content: message
        ? `(stub) LLM call not implemented yet. You said: "${message}"`
        : '(stub) LLM call not implemented yet.',
    },
  });
});
