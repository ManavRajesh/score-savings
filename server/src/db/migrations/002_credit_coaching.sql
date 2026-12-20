ALTER TABLE assessments
  ADD COLUMN report_date DATE;

UPDATE assessments
SET report_date = created_at::date
WHERE report_date IS NULL;

ALTER TABLE assessments
  ALTER COLUMN report_date SET NOT NULL,
  ALTER COLUMN report_date SET DEFAULT CURRENT_DATE,
  ALTER COLUMN loan_paise DROP NOT NULL,
  ALTER COLUMN tenure_years DROP NOT NULL,
  ALTER COLUMN projected_score DROP NOT NULL,
  ALTER COLUMN current_rate_bps DROP NOT NULL,
  ALTER COLUMN projected_rate_bps DROP NOT NULL,
  ALTER COLUMN saving_monthly_paise DROP NOT NULL,
  ALTER COLUMN saving_total_paise DROP NOT NULL;

CREATE TABLE assessment_actions (
  assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  profile_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  action_id     TEXT NOT NULL,
  completed_at  TIMESTAMPTZ,
  PRIMARY KEY (assessment_id, action_id)
);

CREATE INDEX idx_assessment_actions_profile_assessment
  ON assessment_actions (profile_id, assessment_id);

CREATE INDEX idx_assessments_profile_report_date
  ON assessments (profile_id, report_date DESC, created_at DESC);
