-- =====================================================================
-- 0003 — P2 USER_ISOLATION  (T-10, T-11, T-12)
-- =====================================================================
-- Forward-only migration. Idempotent where possible. Apply against an
-- existing P0+P1 Supabase database, OR re-run db/schema.sql which now
-- embeds the same DDL inline.
--
-- This project uses a self-hosted Supabase (not Lovable Cloud), so apply
-- this file manually:
--     psql "$DATABASE_URL" -f db/migrations/0003_user_isolation.sql
--
-- Effect:
--   • incidents.owner_id, patterns.owner_id, incident_events.logged_by
--     columns, defaulting to auth.uid().
--   • patterns identity now keyed on
--     (owner_id, service, symptom_fingerprint, first_action) so two users
--     training on the same fingerprint don't collide.
--   • RLS enabled on incidents, incident_events, artifacts, patterns with
--     owner-scoped policies. Patterns are NOT globally readable in V1 —
--     user-level isolation only, per launch plan.
--
-- Pre-existing rows (if any) will have owner_id = NULL and be invisible
-- under RLS. For an empty PMF-test DB this is intentional. For a populated
-- DB, backfill owner_id to a real auth.users(id) BEFORE flipping the
-- feature flag client-side.
-- =====================================================================

BEGIN;

-- ---------- columns ---------------------------------------------------
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS owner_id UUID DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE patterns
  ADD COLUMN IF NOT EXISTS owner_id UUID DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE incident_events
  ADD COLUMN IF NOT EXISTS logged_by UUID DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS incidents_owner_idx        ON incidents (owner_id);
CREATE INDEX IF NOT EXISTS patterns_owner_idx         ON patterns (owner_id, service, symptom_fingerprint);
CREATE INDEX IF NOT EXISTS incident_events_logger_idx ON incident_events (logged_by);

-- ---------- patterns identity rekey -----------------------------------
ALTER TABLE patterns DROP CONSTRAINT IF EXISTS patterns_identity_unique;
ALTER TABLE patterns
  ADD CONSTRAINT patterns_identity_unique
  UNIQUE (owner_id, service, symptom_fingerprint, first_action);

-- ---------- RLS -------------------------------------------------------
ALTER TABLE incidents        ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_events  ENABLE ROW LEVEL SECURITY;
ALTER TABLE artifacts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE patterns         ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS incidents_owner_select ON incidents;
DROP POLICY IF EXISTS incidents_owner_insert ON incidents;
DROP POLICY IF EXISTS incidents_owner_update ON incidents;
DROP POLICY IF EXISTS incidents_owner_delete ON incidents;
CREATE POLICY incidents_owner_select ON incidents
  FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY incidents_owner_insert ON incidents
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY incidents_owner_update ON incidents
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY incidents_owner_delete ON incidents
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS incident_events_parent ON incident_events;
CREATE POLICY incident_events_parent ON incident_events
  FOR ALL TO authenticated
  USING      (EXISTS (SELECT 1 FROM incidents i WHERE i.id = incident_id AND i.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM incidents i WHERE i.id = incident_id AND i.owner_id = auth.uid()));

DROP POLICY IF EXISTS artifacts_parent ON artifacts;
CREATE POLICY artifacts_parent ON artifacts
  FOR ALL TO authenticated
  USING      (EXISTS (SELECT 1 FROM incidents i WHERE i.id = incident_id AND i.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM incidents i WHERE i.id = incident_id AND i.owner_id = auth.uid()));

DROP POLICY IF EXISTS patterns_read          ON patterns;
DROP POLICY IF EXISTS patterns_owner_select  ON patterns;
DROP POLICY IF EXISTS patterns_owner_insert  ON patterns;
DROP POLICY IF EXISTS patterns_owner_update  ON patterns;
DROP POLICY IF EXISTS patterns_owner_delete  ON patterns;
CREATE POLICY patterns_owner_select ON patterns
  FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY patterns_owner_insert ON patterns
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY patterns_owner_update ON patterns
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY patterns_owner_delete ON patterns
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

COMMIT;
