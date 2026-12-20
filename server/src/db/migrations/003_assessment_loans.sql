ALTER TABLE assessments
  ADD COLUMN has_loans BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN loan_types TEXT[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT assessments_loan_selection_consistent CHECK (
    (has_loans AND cardinality(loan_types) > 0)
    OR (NOT has_loans AND cardinality(loan_types) = 0)
  );
