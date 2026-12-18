import { createApp } from '../server/src/app.js';
import { pool } from '../server/src/db/pool.js';

// Export the Express app for Vercel Serverless Functions (no app.listen()).
export default createApp({ db: pool });
