import 'dotenv/config'; // loads server/.env for local (non-Docker) runs; no-op if absent
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './db/index.js'; // initializes the SQLite file and schema on startup
import { chatRouter } from './routes/chat.js';
import { conversationsRouter } from './routes/conversations.js';
import { tripPlansRouter } from './routes/tripPlans.js';
import { settingsRouter } from './routes/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';
const port = process.env.PORT || 3000;

const app = express();
app.use(express.json());

if (!isProduction) {
  const cors = (await import('cors')).default;
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
}

app.use('/api/chat', chatRouter);
app.use('/api/conversations', conversationsRouter);
app.use('/api/trip-plans', tripPlansRouter);
app.use('/api/settings', settingsRouter);

const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(publicDir, 'index.html'), (err) => {
    if (err) next();
  });
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
