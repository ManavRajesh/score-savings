# Score to Savings

A credit score coach for Indian home-loan borrowers. Enter your credit report details to get a ranked action plan, see how much a lower interest rate band saves on a home loan, and track score and rupee savings over time.

## Tech Stack

- **Client:** React (Vite)
- **Server:** Node.js + Express + Zod
- **Database:** PostgreSQL 16 (via Docker Compose)

## Setup & Run

1. **Create environment config:**

   ```bash
   cp .env.example .env
   ```

2. **Install dependencies (root, server, client):**

   ```bash
   npm run install:all
   ```

3. **Start Docker Desktop**, then run **one command** to start Postgres, run migrations, and launch both server and client:

   ```bash
   npm run dev
   ```

   - Server: `http://localhost:4000`
   - Client: `http://localhost:5173`

## Individual Commands

- Start Postgres only: `npm run db:up`
- Stop Postgres: `npm run db:down`
- Run database migrations: `npm run db:migrate`
- Start server only: `npm run dev:server`
- Start client only: `npm run dev:client`
- Run server tests: `npm --prefix server test`
- Run client tests: `npm --prefix client test`

## Verify Health & Database Tables

```bash
curl -i http://localhost:4000/health
docker compose exec postgres psql -U postgres -d score_savings -c "\dt"
```

## API Endpoints

All `/v1` user-scoped endpoints require header `X-Device-Id` (a client-generated UUID, never logged or returned in responses).

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service and PostgreSQL connectivity check |
| `GET` | `/v1/config` | Returns rate bands (`bps`), input limits, and loan tenure range |
| `POST` | `/v1/preview` | Validates inputs and returns live plan + savings with no DB write |
| `POST` | `/v1/assessments` | Saves an assessment idempotently (`Idempotency-Key` required, returns `201` or `422` on body mismatch) |
| `GET` | `/v1/assessments` | Cursor-paginated history (`limit` default `20`, max `50`, newest first) |
| `GET` | `/v1/assessments/:id` | Returns a single saved assessment (`404` if missing or owned by another device) |
| `GET` | `/v1/progress` | Returns chronological score points, cumulative rupee savings vs. first assessment, and next open action |
| `POST` | `/v1/events` | Ingests batched, non-PII funnel events (`fetch` keepalive or `navigator.sendBeacon`) |
| `GET` | `/v1/funnel` | Returns event and unique-profile counts for each funnel step |

## Design Decisions

- **Paise and basis points:** All monetary values are stored (`BIGINT`) and returned in integer paise (`₹1 = 100` paise), and interest rates in integer basis points (`1% = 100` bps). Monthly EMI rounds once in `roundPaise()` (`savingTotalPaise = savingMonthlyPaise * months`) and card paydown uses integer division, avoiding floating-point drift across calculations.
- **Idempotency:** `POST /v1/assessments` enforces `PRIMARY KEY (profile_id, key)` inside a single Postgres transaction (`INSERT ... ON CONFLICT DO NOTHING`). Concurrent or repeated retries wait on the key lock and replay the stored response and status (`201`) with zero duplicate assessment rows, while reusing a key with a different payload returns `422`.
- **Why PostgreSQL:** Postgres gives transactional primary-key conflict locking for safe idempotency, strict `CHECK` constraints on integer ranges, `JSONB` for stored responses and non-PII event properties, and composite B-tree indexing `(profile_id, created_at DESC)` for cursor pagination and progress timelines.
- **Illustrative data:** The score-to-rate table (`BANDS` in `server/src/engine/config.js`) and action point estimates (`buildPlan`) are rule-of-thumb illustrative figures for borrower education—not official bureau scoring models or binding lender quotes.

## Next Steps (Out of Scope for v1)

- Support **new-to-credit (NTC)** borrowers (bureau scores `-1` or `0` with no credit history).
- Add **user login / authentication** (migrating or linking anonymous per-device profiles to authenticated accounts).
