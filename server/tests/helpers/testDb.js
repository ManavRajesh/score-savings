import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../src/config/env.js';
import { createPool } from '../../src/db/pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../../src/db/migrations');

function getTestDbUrl() {
  if (process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'TEST_DATABASE_URL or DATABASE_URL is required to run database tests. Copy .env.example to .env.'
    );
  }
  const parsed = new URL(process.env.DATABASE_URL);
  parsed.pathname = '/score_savings_test';
  return parsed.toString();
}

export async function setupTestDb() {
  const testDbUrl = getTestDbUrl();
  const parsed = new URL(testDbUrl);
  const dbName = parsed.pathname.slice(1);

  const adminUrl = new URL(testDbUrl);
  adminUrl.pathname = '/postgres';

  const adminPool = createPool(adminUrl.toString());
  try {
    const exists = await adminPool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName]
    );
    if (exists.rowCount === 0) {
      // Safe identifier quoting for local test database creation
      await adminPool.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
    }
  } finally {
    await adminPool.end();
  }

  const testPool = createPool(testDbUrl);
  await testPool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const files = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql'))
    .sort();
  const hasTables = await testPool.query(
    "SELECT to_regclass('public.assessments') AS tbl"
  );
  for (const file of files) {
    const alreadyApplied = await testPool.query(
      'SELECT 1 FROM schema_migrations WHERE version = $1',
      [file]
    );
    if (alreadyApplied.rowCount > 0) {
      continue;
    }

    // Older test databases were initialized directly from 001 without tracking it.
    if (file === '001_init.sql' && hasTables.rows[0].tbl) {
      await testPool.query(
        'INSERT INTO schema_migrations (version) VALUES ($1)',
        [file]
      );
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    await testPool.query('BEGIN');
    try {
      await testPool.query(sql);
      await testPool.query(
        'INSERT INTO schema_migrations (version) VALUES ($1)',
        [file]
      );
      await testPool.query('COMMIT');
    } catch (err) {
      await testPool.query('ROLLBACK');
      throw err;
    }
  }

  return testPool;
}

export async function truncateTestTables(testPool) {
  await testPool.query(
    'TRUNCATE TABLE idempotency_keys, events, assessment_actions, assessments, profiles CASCADE'
  );
}
