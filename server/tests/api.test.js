import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { setupTestDb, truncateTestTables } from './helpers/testDb.js';

const DEVICE_A = '11111111-1111-4111-8111-111111111111';
const DEVICE_B = '22222222-2222-4222-8222-222222222222';
const REPORT_DATE = new Date().toISOString().slice(0, 10);

const VALID_BODY = {
  score: 690,
  reportDate: REPORT_DATE,
  lateCount: 1,
  limitPaise: 20_000_000,
  utilisationPct: 65,
  oldestAccountYears: 2,
  enquiries6m: 3,
  hasLoans: false,
  loanTypes: [],
};

let testPool;
let app;

beforeAll(async () => {
  testPool = await setupTestDb();
  app = createApp({ db: testPool });
});

beforeEach(async () => {
  await truncateTestTables(testPool);
});

afterAll(async () => {
  if (testPool) {
    await testPool.end();
  }
});

describe('GET /v1/config', () => {
  it('returns report input limits and the recommended utilization target', async () => {
    const res = await request(app).get('/v1/config');

    expect(res.status).toBe(200);
    expect(res.body.inputLimits.score).toEqual({ min: 300, max: 900 });
    expect(res.body.inputLimits.loanPaise).toBeUndefined();
    expect(res.body.recommendedUtilisationPct).toBe(30);
    expect(res.body.loanTypes.map((type) => type.label)).toContain(
      'Loan against property'
    );
  });
});

describe('POST /v1/preview', () => {
  it('returns a practical plan without predicting score gains or writing database rows', async () => {
    const res = await request(app)
      .post('/v1/preview')
      .set('X-Device-Id', DEVICE_A)
      .send(VALID_BODY);

    expect(res.status).toBe(200);
    expect(res.body.id).toBeUndefined();
    expect(res.body.plan.map((action) => action.id)).toEqual([
      'protect-payment-history',
      'lower-utilisation',
      'review-report',
      'pause-applications',
      'keep-oldest-account',
    ]);
    expect(res.body.plan[1].paydownPaise).toBe(7_000_000);
    expect(res.body.projectedScore).toBeUndefined();
    expect(res.body.savings).toBeUndefined();

    const assessmentsCount = await testPool.query(
      'SELECT COUNT(*)::int AS cnt FROM assessments'
    );
    const profilesCount = await testPool.query(
      'SELECT COUNT(*)::int AS cnt FROM profiles'
    );
    expect(assessmentsCount.rows[0].cnt).toBe(0);
    expect(profilesCount.rows[0].cnt).toBe(0);
  });

  it('returns 400 on invalid body or missing X-Device-Id', async () => {
    const badBody = await request(app)
      .post('/v1/preview')
      .set('X-Device-Id', DEVICE_A)
      .send({ ...VALID_BODY, score: 950 });
    expect(badBody.status).toBe(400);
    expect(badBody.body.error.code).toBe('VALIDATION_ERROR');

    const badDevice = await request(app)
      .post('/v1/preview')
      .send(VALID_BODY);
    expect(badDevice.status).toBe(400);
    expect(badDevice.body.error.code).toBe('INVALID_DEVICE_ID');
  });
});

describe('POST /v1/assessments', () => {
  it('saves the entered report facts and an open action checklist', async () => {
    const res = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-key-0001')
      .send(VALID_BODY);

    expect(res.status).toBe(201);
    expect(res.body.id).toBeTypeOf('string');
    expect(res.body.input.score).toBe(690);
    expect(res.body.input.reportDate).toBe(REPORT_DATE);
    expect(res.body.input.hasLoans).toBe(false);
    expect(res.body.input.loanTypes).toEqual([]);
    expect(res.body.plan.map((action) => action.completed)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(res.body.projectedScore).toBeUndefined();
    expect(res.body.savings).toBeUndefined();

    // Verify pg BIGINT columns were converted to JS Numbers
    expect(typeof res.body.input.limitPaise).toBe('number');

    // Never leak device_id or profile_id
    expect(JSON.stringify(res.body)).not.toContain(DEVICE_A);
    expect(res.body.profileId).toBeUndefined();
  });

  it('saves reported loan types and uses them to tailor payment guidance', async () => {
    const res = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-loans-0001')
      .send({
        ...VALID_BODY,
        hasLoans: true,
        loanTypes: ['home', 'personal'],
      });

    expect(res.status).toBe(201);
    expect(res.body.input.hasLoans).toBe(true);
    expect(res.body.input.loanTypes).toEqual(['home', 'personal']);
    expect(res.body.plan[0].reason).toContain('Home loan, Personal loan');
  });

  it('returns 400 with field errors for invalid body', async () => {
    const res = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-key-0002')
      .send({
        ...VALID_BODY,
        score: 250,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.path)).toEqual(
      expect.arrayContaining(['score'])
    );
  });

  it('returns 400 when unknown fields are included', async () => {
    const res = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-key-0003')
      .send({
        ...VALID_BODY,
        extraField: 'unexpected',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when X-Device-Id is missing or not a UUID', async () => {
    const missing = await request(app)
      .post('/v1/assessments')
      .set('Idempotency-Key', 'idem-key-0004')
      .send(VALID_BODY);
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('INVALID_DEVICE_ID');

    const invalid = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', 'not-a-uuid')
      .set('Idempotency-Key', 'idem-key-0005')
      .send(VALID_BODY);
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('INVALID_DEVICE_ID');
  });

  it('returns 400 when Idempotency-Key is missing or too short', async () => {
    const missing = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .send(VALID_BODY);
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('INVALID_IDEMPOTENCY_KEY');

    const tooShort = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'short')
      .send(VALID_BODY);
    expect(tooShort.status).toBe(400);
    expect(tooShort.body.error.code).toBe('INVALID_IDEMPOTENCY_KEY');
  });

  it('replays same response and creates only 1 row on repeated Idempotency-Key with same body', async () => {
    const first = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-repeat-0001')
      .send(VALID_BODY);

    const second = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-repeat-0001')
      .send(VALID_BODY);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);

    const countRes = await testPool.query('SELECT COUNT(*)::int AS cnt FROM assessments');
    expect(countRes.rows[0].cnt).toBe(1);
  });

  it('handles simultaneous identical requests safely with only 1 assessment row', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/v1/assessments')
        .set('X-Device-Id', DEVICE_A)
        .set('Idempotency-Key', 'idem-concurrent-0001')
        .send(VALID_BODY),
      request(app)
        .post('/v1/assessments')
        .set('X-Device-Id', DEVICE_A)
        .set('Idempotency-Key', 'idem-concurrent-0001')
        .send(VALID_BODY),
    ]);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r1.body.id).toBe(r2.body.id);

    const countRes = await testPool.query('SELECT COUNT(*)::int AS cnt FROM assessments');
    expect(countRes.rows[0].cnt).toBe(1);
  });

  it('returns 422 when reusing the same Idempotency-Key with a different body', async () => {
    const first = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-mismatch-0001')
      .send(VALID_BODY);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-mismatch-0001')
      .send({ ...VALID_BODY, score: 720 });

    expect(second.status).toBe(422);
    expect(second.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });
});

describe('GET /v1/assessments/:id and pagination', () => {
  it('returns 404 when requesting another device assessment id', async () => {
    const created = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-owned-0001')
      .send(VALID_BODY);
    expect(created.status).toBe(201);

    const ownGet = await request(app)
      .get(`/v1/assessments/${created.body.id}`)
      .set('X-Device-Id', DEVICE_A);
    expect(ownGet.status).toBe(200);
    expect(ownGet.body.id).toBe(created.body.id);

    const otherGet = await request(app)
      .get(`/v1/assessments/${created.body.id}`)
      .set('X-Device-Id', DEVICE_B);
    expect(otherGet.status).toBe(404);
  });

  it('returns newest first and a working nextCursor for pagination', async () => {
    const createdIds = [];
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app)
        .post('/v1/assessments')
        .set('X-Device-Id', DEVICE_A)
        .set('Idempotency-Key', `idem-page-${i}-${crypto.randomUUID()}`)
        .send({ ...VALID_BODY, score: 650 + i * 10 });
      expect(res.status).toBe(201);
      createdIds.push(res.body.id);
    }

    const page1 = await request(app)
      .get('/v1/assessments?limit=2')
      .set('X-Device-Id', DEVICE_A);
    expect(page1.status).toBe(200);
    expect(page1.body.items.map((x) => x.id)).toEqual([
      createdIds[4],
      createdIds[3],
    ]);
    expect(page1.body.nextCursor).toBeTypeOf('string');

    const page2 = await request(app)
      .get(`/v1/assessments?limit=2&cursor=${page1.body.nextCursor}`)
      .set('X-Device-Id', DEVICE_A);
    expect(page2.status).toBe(200);
    expect(page2.body.items.map((x) => x.id)).toEqual([
      createdIds[2],
      createdIds[1],
    ]);
    expect(page2.body.nextCursor).toBeTypeOf('string');

    const page3 = await request(app)
      .get(`/v1/assessments?limit=2&cursor=${page2.body.nextCursor}`)
      .set('X-Device-Id', DEVICE_A);
    expect(page3.status).toBe(200);
    expect(page3.body.items.map((x) => x.id)).toEqual([createdIds[0]]);
    expect(page3.body.nextCursor).toBeNull();
  });

  it('lets only the owning device update actions in a saved plan', async () => {
    const created = await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-action-status-001')
      .send(VALID_BODY);

    const actionId = 'lower-utilisation';
    const completed = await request(app)
      .patch(`/v1/assessments/${created.body.id}/actions/${actionId}`)
      .set('X-Device-Id', DEVICE_A)
      .send({ completed: true });

    expect(completed.status).toBe(200);
    expect(completed.body).toEqual({ id: actionId, completed: true });

    const ownAssessment = await request(app)
      .get(`/v1/assessments/${created.body.id}`)
      .set('X-Device-Id', DEVICE_A);
    expect(
      ownAssessment.body.plan.find((action) => action.id === actionId).completed
    ).toBe(true);

    const otherDevice = await request(app)
      .patch(`/v1/assessments/${created.body.id}/actions/${actionId}`)
      .set('X-Device-Id', DEVICE_B)
      .send({ completed: false });
    expect(otherDevice.status).toBe(404);

    const unknownAction = await request(app)
      .patch(`/v1/assessments/${created.body.id}/actions/not-a-real-action`)
      .set('X-Device-Id', DEVICE_A)
      .send({ completed: true });
    expect(unknownAction.status).toBe(400);
  });
});

describe('rate limiting', () => {
  it('enforces stricter limits on POST than GET', async () => {
    const strictApp = createApp({
      db: testPool,
      rateLimits: { getLimit: 5, postLimit: 2 },
    });

    for (let i = 0; i < 2; i += 1) {
      const ok = await request(strictApp)
        .post('/v1/assessments')
        .set('X-Device-Id', DEVICE_A)
        .set('Idempotency-Key', `idem-rl-${i}-0000`)
        .send(VALID_BODY);
      expect(ok.status).toBe(201);
    }

    const blockedPost = await request(strictApp)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-rl-2-0000')
      .send(VALID_BODY);
    expect(blockedPost.status).toBe(429);

    // GET limiter still allows requests when POST limiter is exhausted
    const getOk = await request(strictApp)
      .get('/v1/assessments')
      .set('X-Device-Id', DEVICE_A);
    expect(getOk.status).toBe(200);
  });
});

describe('GET /v1/progress', () => {
  it('returns an empty progress summary when no assessments exist', async () => {
    const res = await request(app)
      .get('/v1/progress')
      .set('X-Device-Id', DEVICE_A);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      count: 0,
      points: [],
      firstScore: null,
      latestScore: null,
      scoreDelta: 0,
      latestAssessmentId: null,
      latestPlan: [],
      nextAction: null,
    });
  });

  it('tracks entered report scores and the current open action checklist', async () => {
    await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-prog-0001')
      .send({ ...VALID_BODY, reportDate: '2026-10-01' });

    // Month 2: user cleared late payment and lowered utilisation, score rose 690 -> 751
    await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_A)
      .set('Idempotency-Key', 'idem-prog-0002')
      .send({
        ...VALID_BODY,
        reportDate: '2026-11-01',
        score: 751,
        lateCount: 0,
        utilisationPct: 25,
        enquiries6m: 3,
      });

    // Different device should not appear in DEVICE_A progress
    await request(app)
      .post('/v1/assessments')
      .set('X-Device-Id', DEVICE_B)
      .set('Idempotency-Key', 'idem-prog-other')
      .send({ ...VALID_BODY, score: 820 });

    const res = await request(app)
      .get('/v1/progress')
      .set('X-Device-Id', DEVICE_A);

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.points.map((p) => p.score)).toEqual([690, 751]);
    expect(res.body.points.map((p) => p.reportDate)).toEqual([
      '2026-10-01',
      '2026-11-01',
    ]);
    expect(res.body.firstScore).toBe(690);
    expect(res.body.latestScore).toBe(751);
    expect(res.body.scoreDelta).toBe(61);
    expect(res.body.latestPlan.every((action) => !action.completed)).toBe(true);
    expect(res.body.nextAction.id).toBe('review-report');
    expect(res.body.projectedScore).toBeUndefined();
    expect(res.body.cumulativeSavingTotalPaise).toBeUndefined();
  });
});

describe('POST /v1/events & GET /v1/funnel', () => {
  it('stores batched events via header or sendBeacon text/plain payload and returns funnel counts', async () => {
    const firstBatch = await request(app)
      .post('/v1/events')
      .set('X-Device-Id', DEVICE_A)
      .send({
        events: [
          { name: 'assessment_started', properties: {} },
          { name: 'assessment_completed', properties: {} },
          {
            name: 'action_expanded',
            properties: { actionId: 'lower-utilisation', expanded: true },
          },
        ],
      });

    expect(firstBatch.status).toBe(202);
    expect(firstBatch.body).toEqual({ accepted: 3 });

    // Simulate navigator.sendBeacon sending text/plain JSON with deviceId in body
    const beaconBatch = await request(app)
      .post('/v1/events')
      .set('Content-Type', 'text/plain')
      .send(
        JSON.stringify({
          deviceId: DEVICE_B,
          events: [
            { name: 'assessment_started', properties: {} },
            { name: 'progress_viewed', properties: {} },
          ],
        })
      );

    expect(beaconBatch.status).toBe(202);
    expect(beaconBatch.body).toEqual({ accepted: 2 });

    const funnel = await request(app).get('/v1/funnel');
    expect(funnel.status).toBe(200);
    expect(funnel.body.counts).toEqual({
      assessment_started: 2,
      assessment_completed: 1,
      action_expanded: 1,
      progress_viewed: 1,
    });
    expect(funnel.body.steps).toEqual([
      { name: 'assessment_started', count: 2, uniqueProfiles: 2 },
      { name: 'assessment_completed', count: 1, uniqueProfiles: 1 },
      { name: 'action_expanded', count: 1, uniqueProfiles: 1 },
      { name: 'progress_viewed', count: 1, uniqueProfiles: 1 },
    ]);
  });

  it('rejects unknown event names and personal data fields with 400', async () => {
    const badName = await request(app)
      .post('/v1/events')
      .set('X-Device-Id', DEVICE_A)
      .send({
        events: [{ name: 'unknown_event', properties: {} }],
      });
    expect(badName.status).toBe(400);

    const piiAttempt = await request(app)
      .post('/v1/events')
      .set('X-Device-Id', DEVICE_A)
      .send({
        events: [
          {
            name: 'assessment_started',
            properties: { email: 'user@example.com' },
          },
        ],
      });
    expect(piiAttempt.status).toBe(400);
    expect(piiAttempt.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('security headers, CORS, and error handler', () => {
  it('sets helmet headers, limits CORS to client origin, and hides internal details on errors', async () => {
    const allowed = await request(app)
      .get('/v1/config')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173'
    );

    const blocked = await request(app)
      .get('/v1/config')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();

    const malformed = await request(app)
      .post('/v1/preview')
      .set('X-Device-Id', DEVICE_A)
      .set('Content-Type', 'application/json')
      .send('{"score":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_JSON');
    expect(JSON.stringify(malformed.body)).not.toContain('SyntaxError');
  });
});
