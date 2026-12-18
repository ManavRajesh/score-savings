import '../config/env.js';
import pg from 'pg';

const { Pool } = pg;

export function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

export function createPool(connectionString = getDatabaseUrl()) {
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

const defaultConnectionString = getDatabaseUrl();
export const pool = defaultConnectionString
  ? createPool(defaultConnectionString)
  : null;
