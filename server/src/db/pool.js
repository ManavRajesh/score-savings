import '../config/env.js';
import pg from 'pg';

const { Pool } = pg;

export function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL environment variable is required. Copy .env.example to .env.'
    );
  }

  return new Pool({
    connectionString,
    max: process.env.VERCEL ? 3 : 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
}

export const pool = process.env.DATABASE_URL
  ? createPool(process.env.DATABASE_URL)
  : null;
