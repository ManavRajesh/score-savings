import './config/env.js';
import { createApp } from './app.js';
import { pool } from './db/pool.js';

if (!pool) {
  console.error(
    'Missing DATABASE_URL. Copy .env.example to .env before starting the server.'
  );
  process.exit(1);
}

const port = Number(process.env.PORT || 4000);
const app = createApp();

const server = app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
