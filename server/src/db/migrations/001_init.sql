CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Anonymous per-device profiles (device_id is treated as a secret token)
CREATE TABLE profiles (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id  TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Saved credit score assessments & home loan savings snapshots
CREATE TABLE assessments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id           UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  score                INTEGER NOT NULL CHECK (score BETWEEN 300 AND 900),
  late_count           INTEGER NOT NULL CHECK (late_count BETWEEN 0 AND 50),
  limit_paise          BIGINT NOT NULL CHECK (limit_paise >= 0),
  utilisation_pct      INTEGER NOT NULL CHECK (utilisation_pct BETWEEN 0 AND 100),
  oldest_account_years INTEGER NOT NULL CHECK (oldest_account_years BETWEEN 0 AND 60),
  enquiries_6m         INTEGER NOT NULL CHECK (enquiries_6m >= 0),
  loan_paise           BIGINT NOT NULL CHECK (loan_paise > 0),
  tenure_years         INTEGER NOT NULL CHECK (tenure_years BETWEEN 5 AND 30),
  projected_score      INTEGER NOT NULL CHECK (projected_score BETWEEN 300 AND 900),
  current_rate_bps     INTEGER NOT NULL CHECK (current_rate_bps > 0),
  projected_rate_bps   INTEGER NOT NULL CHECK (projected_rate_bps > 0),
  saving_monthly_paise BIGINT NOT NULL CHECK (saving_monthly_paise >= 0),
  saving_total_paise   BIGINT NOT NULL CHECK (saving_total_paise >= 0),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevents duplicate writes per profile when clients retry mutations
CREATE TABLE idempotency_keys (
  profile_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  key             TEXT NOT NULL,
  request_hash    TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  response_body   JSONB NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, key)
);

-- Non-PII product telemetry events per device profile
CREATE TABLE events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_assessments_profile_created_at
  ON assessments (profile_id, created_at DESC);

CREATE INDEX idx_events_profile_created_at
  ON events (profile_id, created_at DESC);

CREATE INDEX idx_events_name_created_at
  ON events (name, created_at DESC);

CREATE INDEX idx_idempotency_keys_created_at
  ON idempotency_keys (created_at);
