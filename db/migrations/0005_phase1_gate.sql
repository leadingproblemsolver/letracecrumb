BEGIN;

-- CB-1 / HP-3: suggestions_shown + reasoning_note on incident_events
ALTER TABLE incident_events
  ADD COLUMN IF NOT EXISTS suggestions_shown JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reasoning_note TEXT;

COMMENT ON COLUMN incident_events.suggestions_shown
  IS 'Full [{rank,action,source,confidence}] array at time of first action';

-- CB-2: rollback_count + last_seen_at on patterns
ALTER TABLE patterns
  ADD COLUMN IF NOT EXISTS rollback_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

-- CB-2: outcome enum expansion
ALTER TABLE incidents DROP CONSTRAINT IF EXISTS incidents_outcome_valid;
ALTER TABLE incidents
  ADD CONSTRAINT incidents_outcome_valid
  CHECK (outcome IS NULL OR outcome IN ('success','resolved','mitigated','rolled_back','escalated'));

ALTER TABLE artifacts DROP CONSTRAINT IF EXISTS artifacts_outcome_valid;
ALTER TABLE artifacts
  ADD CONSTRAINT artifacts_outcome_valid
  CHECK (outcome IN ('success','resolved','mitigated','rolled_back','escalated'));

-- CB-4: symptom_fingerprint_tokens JSONB + GIN indexes
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS symptom_fingerprint_tokens JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE patterns
  ADD COLUMN IF NOT EXISTS symptom_fingerprint_tokens JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS incidents_fp_tokens_gin
  ON incidents USING GIN (symptom_fingerprint_tokens);

CREATE INDEX IF NOT EXISTS patterns_fp_tokens_gin
  ON patterns USING GIN (symptom_fingerprint_tokens);

-- CB-5: recommendations table + RLS
CREATE TABLE IF NOT EXISTS recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  rank SMALLINT NOT NULL CHECK (rank BETWEEN 1 AND 3),
  action TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('FROM_HISTORY','HEURISTIC')),
  confidence NUMERIC(4,3),
  matched_patterns INT NOT NULL DEFAULT 0,
  created_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE recommendations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recommendations_parent ON recommendations;
CREATE POLICY recommendations_parent ON recommendations
  FOR ALL TO authenticated
  USING      (EXISTS (SELECT 1 FROM incidents i WHERE i.id = incident_id AND i.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM incidents i WHERE i.id = incident_id AND i.owner_id = auth.uid()));

-- HP-6: artifact evidence fields
ALTER TABLE artifacts
  ADD COLUMN IF NOT EXISTS suggestions_shown_all JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS divergence_type TEXT,
  ADD COLUMN IF NOT EXISTS per_step_divergence JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS root_cause_status TEXT NOT NULL DEFAULT 'pending';

-- MP-1: severity
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS severity TEXT NOT NULL DEFAULT 'P2'
  CHECK (severity IN ('P1','P2','P3','P4'));

COMMIT;