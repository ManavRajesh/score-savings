# Credit Score Coach

A credit-score coaching app for Indian borrowers. Users enter details from a credit report, get practical steps based on those details, save a checklist, mark actions complete, and compare scores from reports they add over time.

The app does not connect to a credit bureau, verify entered information, predict score increases, or guarantee a result. Its recommendations are educational guidance based on the information the user provides.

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
| `GET` | `/v1/config` | Returns accepted report-input limits and the utilization guidance target |
| `POST` | `/v1/preview` | Validates user-entered report details and returns recommended actions without a DB write |
| `POST` | `/v1/assessments` | Saves report details and an open action checklist idempotently (`Idempotency-Key` required) |
| `PATCH` | `/v1/assessments/:id/actions/:actionId` | Marks an action complete or reopens it for the owning device |
| `GET` | `/v1/assessments` | Cursor-paginated history (`limit` default `20`, max `50`, newest first) |
| `GET` | `/v1/assessments/:id` | Returns one saved report and its action status (`404` if missing or owned by another device) |
| `GET` | `/v1/progress` | Returns scores entered from reports over time and the latest saved action checklist |
| `POST` | `/v1/events` | Ingests batched, non-PII funnel events (`fetch` keepalive or `navigator.sendBeacon`) |
| `GET` | `/v1/funnel` | Returns event and unique-profile counts for each funnel step |

## Coaching Flow

- Users enter the score and report date shown on their report, along with recent late payments, total card limit and utilization, oldest account age, and recent applications.
- The rules engine creates a prioritized checklist: address late payments, lower high utilization where affordable, review report entries, avoid unnecessary new applications, and keep older accounts open where appropriate.
- The utilization action estimates a paydown amount to reach roughly 30% from the entered limit and utilization; it is guidance, not a guarantee of a score change.
- Users save a plan, track completion of each action, and add later report scores to see their reported score history. Score history reflects user-entered values and is not independently verified.

## Design Decisions

- **Idempotency:** `POST /v1/assessments` enforces `PRIMARY KEY (profile_id, key)` inside a single Postgres transaction (`INSERT ... ON CONFLICT DO NOTHING`). Concurrent or repeated retries wait on the key lock and replay the stored response and status (`201`) with zero duplicate assessment rows, while reusing a key with a different payload returns `422`.
- **Why PostgreSQL:** Postgres gives transactional primary-key conflict locking for safe idempotency, strict `CHECK` constraints on integer ranges, `JSONB` for stored responses and non-PII event properties, and composite B-tree indexing `(profile_id, created_at DESC)` for cursor pagination and progress timelines.
- **No fabricated outcomes:** The app does not add assumed points to a user's score or present hypothetical loan savings. It records scores supplied by the user and gives them an action checklist instead.
- **Data boundaries:** Report details are manually entered and tied to an anonymous per-device profile. A production bureau integration would require explicit user consent, an authorized provider, and additional privacy/security work.

## Next Steps (Out of Scope for v1)

- Add an authorized, consent-based credit-bureau report connection and validate report data freshness.
- Add account-level balances and payment due dates for more precise, personalized actions and reminders.
- Support new-to-credit borrowers and authenticated accounts with secure profile linking.
- Add **user login / authentication** (migrating or linking anonymous per-device profiles to authenticated accounts).
