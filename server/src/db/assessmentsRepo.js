import { z } from 'zod';
import { assess } from '../engine/assess.js';
import { AppError } from '../middleware/errorHandler.js';

const cursorSchema = z
  .object({
    createdAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/),
    id: z.string().uuid(),
  })
  .strict();

function encodeCursor({ createdAt, id }) {
  return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString(
    'base64url'
  );
}

function decodeCursor(cursor) {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    return cursorSchema.parse(parsed);
  } catch {
    throw new AppError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
  }
}

/**
 * Maps a database assessment row to the API response shape.
 * Explicitly converts pg BIGINT strings to JS Numbers (all validated inputs fit safely).
 */
function mapAssessmentRow(row, precomputedResult = null) {
  const input = {
    score: row.score,
    lateCount: row.late_count,
    limitPaise: Number(row.limit_paise),
    utilisationPct: row.utilisation_pct,
    oldestAccountYears: row.oldest_account_years,
    enquiries6m: row.enquiries_6m,
    loanPaise: Number(row.loan_paise),
    tenureYears: row.tenure_years,
  };

  const derived = precomputedResult ?? assess(input);

  return {
    id: row.id,
    createdAt: row.created_at_iso,
    input,
    plan: derived.plan,
    totalGain: derived.totalGain,
    projectedScore: row.projected_score,
    cappedAt900: derived.cappedAt900,
    alreadyInTopBand: derived.alreadyInTopBand,
    savings: {
      currentRateBps: row.current_rate_bps,
      projectedRateBps: row.projected_rate_bps,
      savingMonthlyPaise: Number(row.saving_monthly_paise),
      savingTotalPaise: Number(row.saving_total_paise),
    },
  };
}

const ASSESSMENT_COLUMNS = `
  id, score, late_count, limit_paise, utilisation_pct,
  oldest_account_years, enquiries_6m, loan_paise, tenure_years,
  projected_score, current_rate_bps, projected_rate_bps,
  saving_monthly_paise, saving_total_paise,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at_iso
`;

/**
 * Atomically creates an assessment or replays a stored idempotent response inside one transaction.
 * Relies on the (profile_id, key) primary key conflict rather than check-then-insert.
 */
export async function createAssessmentWithIdempotency(
  db,
  { profileId, idempotencyKey, requestHash, input, result }
) {
  const client = await db.connect();

  try {
    await client.query('BEGIN');

    // Concurrent requests with the same (profile_id, key) block on the PK index lock
    // until the first transaction commits or rolls back.
    const claim = await client.query(
      `INSERT INTO idempotency_keys (profile_id, key, request_hash, response_status, response_body)
       VALUES ($1, $2, $3, 201, '{}'::jsonb)
       ON CONFLICT (profile_id, key) DO NOTHING
       RETURNING key`,
      [profileId, idempotencyKey, requestHash]
    );

    if (claim.rowCount === 0) {
      const existing = await client.query(
        `SELECT request_hash, response_status, response_body
         FROM idempotency_keys
         WHERE profile_id = $1 AND key = $2`,
        [profileId, idempotencyKey]
      );

      const stored = existing.rows[0];
      if (!stored) {
        throw new AppError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'Idempotency key state could not be resolved'
        );
      }

      if (stored.request_hash !== requestHash) {
        throw new AppError(
          422,
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency-Key was already used with a different request body'
        );
      }

      await client.query('COMMIT');
      return {
        status: stored.response_status,
        body: stored.response_body,
        replayed: true,
      };
    }

    const inserted = await client.query(
      `INSERT INTO assessments (
         profile_id, score, late_count, limit_paise, utilisation_pct,
         oldest_account_years, enquiries_6m, loan_paise, tenure_years,
         projected_score, current_rate_bps, projected_rate_bps,
         saving_monthly_paise, saving_total_paise
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING ${ASSESSMENT_COLUMNS}`,
      [
        profileId,
        input.score,
        input.lateCount,
        input.limitPaise,
        input.utilisationPct,
        input.oldestAccountYears,
        input.enquiries6m,
        input.loanPaise,
        input.tenureYears,
        result.projectedScore,
        result.savings.currentRateBps,
        result.savings.projectedRateBps,
        result.savings.savingMonthlyPaise,
        result.savings.savingTotalPaise,
      ]
    );

    const body = mapAssessmentRow(inserted.rows[0], result);

    await client.query(
      `UPDATE idempotency_keys
       SET response_body = $3::jsonb
       WHERE profile_id = $1 AND key = $2`,
      [profileId, idempotencyKey, JSON.stringify(body)]
    );

    await client.query('COMMIT');
    return { status: 201, body, replayed: false };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function getAssessmentById(db, { profileId, id }) {
  const { rows } = await db.query(
    `SELECT ${ASSESSMENT_COLUMNS}
     FROM assessments
     WHERE id = $1 AND profile_id = $2`,
    [id, profileId]
  );

  if (rows.length === 0) {
    return null;
  }

  return mapAssessmentRow(rows[0]);
}

export async function listAssessments(db, { profileId, limit, cursor }) {
  const fetchLimit = limit + 1;
  let rows;

  if (!cursor) {
    const res = await db.query(
      `SELECT ${ASSESSMENT_COLUMNS}
       FROM assessments
       WHERE profile_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2`,
      [profileId, fetchLimit]
    );
    rows = res.rows;
  } else {
    const { createdAt, id } = decodeCursor(cursor);
    const res = await db.query(
      `SELECT ${ASSESSMENT_COLUMNS}
       FROM assessments
       WHERE profile_id = $1
         AND (created_at, id) < ($2::timestamptz, $3::uuid)
       ORDER BY created_at DESC, id DESC
       LIMIT $4`,
      [profileId, createdAt, id, fetchLimit]
    );
    rows = res.rows;
  }

  const hasMore = rows.length > limit;
  const sliced = hasMore ? rows.slice(0, limit) : rows;
  const items = sliced.map((row) => mapAssessmentRow(row));

  const nextCursor = hasMore
    ? encodeCursor({
        createdAt: items[items.length - 1].createdAt,
        id: items[items.length - 1].id,
      })
    : null;

  return { items, nextCursor };
}

export async function listProgressAssessments(db, { profileId, limit = 200 }) {
  const { rows } = await db.query(
    `SELECT ${ASSESSMENT_COLUMNS}
     FROM assessments
     WHERE profile_id = $1
     ORDER BY created_at ASC, id ASC
     LIMIT $2`,
    [profileId, limit]
  );

  return rows.map((row) => mapAssessmentRow(row));
}
