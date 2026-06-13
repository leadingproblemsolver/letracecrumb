-- =====================================================================
-- 0004 — P3 COLD_START_REPAIR  (T-13, T-14, T-15, T-16)
-- =====================================================================
-- Forward-only migration. Idempotent. Apply against a P0+P1+P2 Supabase
-- database, OR re-run db/schema.sql which now embeds the same DDL.
--
--     psql "$DATABASE_URL" -f db/migrations/0004_cold_start_repair.sql
--
-- Effect:
--   • incidents.last_activity_at column (defaults to now()), backfilled
--     from MAX(incident_events.created_date) or incidents.created_date.
--   • Trigger on incident_events INSERT/DELETE keeps it truthful.
--   • Trigger on incidents UPDATE bumps it when status flips to resolved.
--   • Partial index on (status, last_activity_at) WHERE status='active'
--     keeps staleness scans cheap as resolved incidents accumulate.
--
-- RLS already restricts visibility to owner_id = auth.uid() (P2), so no
-- new policies are required.
-- =====================================================================

BEGIN;

ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Backfill from the most recent event, fallback to incidents.created_date.
UPDATE incidents
   SET last_activity_at = COALESCE(
     (SELECT MAX(created_date) FROM incident_events e WHERE e.incident_id = incidents.id),
     created_date
   )
 WHERE last_activity_at = created_date OR last_activity_at < created_date;

-- ---------- event-driven activity bump --------------------------------
CREATE OR REPLACE FUNCTION sync_incident_last_activity()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE incidents
       SET last_activity_at = now()
     WHERE id = NEW.incident_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE incidents i
       SET last_activity_at = COALESCE(
         (SELECT MAX(created_date) FROM incident_events WHERE incident_id = i.id),
         i.created_date
       )
     WHERE i.id = OLD.incident_id;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_incident_events_last_activity ON incident_events;
CREATE TRIGGER trg_incident_events_last_activity
  AFTER INSERT OR DELETE ON incident_events
  FOR EACH ROW EXECUTE FUNCTION sync_incident_last_activity();

-- ---------- resolve-driven activity bump ------------------------------
-- When an incident flips from active -> resolved, bump activity so a
-- just-resolved incident isn't flagged stale by a backdated event row.
CREATE OR REPLACE FUNCTION bump_incident_activity_on_resolve()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'resolved' AND OLD.status IS DISTINCT FROM 'resolved' THEN
    NEW.last_activity_at := now();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_incidents_resolve_activity ON incidents;
CREATE TRIGGER trg_incidents_resolve_activity
  BEFORE UPDATE ON incidents
  FOR EACH ROW EXECUTE FUNCTION bump_incident_activity_on_resolve();

-- ---------- staleness index ------------------------------------------
CREATE INDEX IF NOT EXISTS incidents_status_activity_idx
  ON incidents (status, last_activity_at)
  WHERE status = 'active';

COMMIT;
