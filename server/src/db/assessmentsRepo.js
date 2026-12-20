import { assess } from '../engine/assess.js';
import { AppError } from '../middleware/errorHandler.js';

const cursorSchema = {
  createdAt: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
  id: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
};

function encodeCursor({ createdAt, id }) {
  return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString(
    'base64url'
  );
}

function decodeCursor(cursor) {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    if (
      typeof parsed.createdAt !== 'string' ||
      !cursorSchema.createdAt.test(parsed.createdAt) ||
      typeof parsed.id !== 'string' ||
      !cursorSchema.id.test(parsed.id)
    ) {
      throw new Error('Invalid cursor');
    }
    return parsed;
  } catch {
    throw new AppError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
  }
}

function mapAssessmentRow(row) {
  const input = {
    score: row.score,
    reportDate: String(row.report_date).slice(0, 10),
    lateCount: row.late_count,
    limitPaise: Number(row.limit_paise),
    utilisationPct: row.utilisation_pct,
    oldestAccountYears: row.oldest_account_years,
    enquiries6m: row.enquiries_6m,
    hasLoans: row.has_loans ?? false,
    loanTypes: row.loan_types ?? [],
  };
  const result = assess(input);

  return {
    id: row.id,
    createdAt: row.created_at_iso,
    reportDate: input.reportDate,
    input,
    factors: result.factors,
    plan: result.plan,
  };
}

const ASSESSMENT_COLUMNS = `
  id, score, report_date, late_count, limit_paise, utilisation_pct,
  oldest_account_years, enquiries_6m, has_loans, loan_types,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at_iso
`;

async function getActionStatuses(db, { profileId, assessmentId }) {
  const { rows } = await db.query(
    `SELECT action_id, completed_at
     FROM assessment_actions
     WHERE profile_id = $1 AND assessment_id = $2`,
    [profileId, assessmentId]
  );

  return new Map(
    rows.map((row) => [row.action_id, row.completed_at !== null])
  );
}

function withActionStatuses(assessment, statuses) {
  return {
    ...assessment,
    plan: assessment.plan.map((action) => ({
      ...action,
      completed: statuses.get(action.id) ?? false,
    })),
  };
}

/**
 * Atomically creates an assessment or replays a stored idempotent response inside one transaction.
 */
export async function createAssessmentWithIdempotency(
  db,
  { profileId, idempotencyKey, requestHash, input, result }
) {
  const client = await db.connect();

  try {
    await client.query('BEGIN');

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
         profile_id, score, report_date, late_count, limit_paise,
         utilisation_pct, oldest_account_years, enquiries_6m,
         has_loans, loan_types
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${ASSESSMENT_COLUMNS}`,
      [
        profileId,
        input.score,
        input.reportDate,
        input.lateCount,
        input.limitPaise,
        input.utilisationPct,
        input.oldestAccountYears,
        input.enquiries6m,
        input.hasLoans,
        input.loanTypes,
      ]
    );

    for (const action of result.plan) {
      await client.query(
        `INSERT INTO assessment_actions (assessment_id, profile_id, action_id)
         VALUES ($1, $2, $3)`,
        [inserted.rows[0].id, profileId, action.id]
      );
    }

    const body = withActionStatuses(
      mapAssessmentRow(inserted.rows[0]),
      new Map()
    );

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

export async function setAssessmentActionStatus(
  db,
  { profileId, assessmentId, actionId, completed }
) {
  const { rows } = await db.query(
    `UPDATE assessment_actions
     SET completed_at = CASE WHEN $4 THEN NOW() ELSE NULL END
     WHERE profile_id = $1 AND assessment_id = $2 AND action_id = $3
     RETURNING action_id, completed_at`,
    [profileId, assessmentId, actionId, completed]
  );

  if (rows.length === 0) {
    return null;
  }

  return {
    id: rows[0].action_id,
    completed: rows[0].completed_at !== null,
  };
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

  const assessment = mapAssessmentRow(rows[0]);
  return withActionStatuses(
    assessment,
    await getActionStatuses(db, { profileId, assessmentId: id })
  );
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
     ORDER BY report_date DESC, created_at DESC
     LIMIT $2`,
    [profileId, limit]
  );

  return rows.reverse().map((row) => mapAssessmentRow(row));
}

export async function getProgressActions(db, { profileId, assessmentId, plan }) {
  const statuses = await getActionStatuses(db, { profileId, assessmentId });
  return withActionStatuses({ plan }, statuses).plan;
}
