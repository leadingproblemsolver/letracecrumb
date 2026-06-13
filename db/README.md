# Database — Single Source of Truth

`db/schema.sql` is the **authoritative** definition of the database and
reflects exactly what the application code reads and writes today
(P0 RETRIEVAL_CORE + P1 DATA_INTEGRITY).

It supersedes and replaces:

- `migrations/0001_symptom_fingerprint.sql`
- `migrations/0002_data_integrity.sql`
- `supabase/migrations/0001_symptom_fingerprint.sql`
- `entities/Incident.schema.json`
- `entities/IncidentEvent.schema.json`
- `entities/Pattern.schema.json`
- `entities/Artifact.schema.json`

Future schema changes must be made **in `db/schema.sql` first**, then
applied to the database via a single timestamped forward migration that
mirrors the diff.

## Tables

| Table             | Purpose                                                        |
|-------------------|----------------------------------------------------------------|
| `incidents`       | Active or resolved triage events                               |
| `incident_events` | Ordered diagnostic timeline, unique on `(incident_id, step_order)` |
| `patterns`        | Learned `(service, symptom_fingerprint, first_action)` counters |
| `artifacts`       | Immutable post-mortem snapshot, one per incident                |

## Invariants enforced in the DB

- `incidents.status ∈ {active, resolved}` and `outcome`/`resolved_at`
  are consistent with `status` (CHECK constraint).
- `incident_events.step_order ≥ 1` and unique per incident.
- `patterns(service, symptom_fingerprint, first_action)` is unique.
- `incidents.step_count` is kept truthful by a trigger on
  `incident_events` as defense-in-depth (the app also writes it).
- `updated_at` is maintained by a shared `set_updated_at` trigger.

## P2 groundwork (USER_ISOLATION)

The bottom of `db/schema.sql` contains a commented block that adds
`incidents.owner_id` + the four RLS policies needed for per-user
isolation. To ship P2:

1. Uncomment the block.
2. Apply as a forward migration.
3. Flip `P2_USER_ISOLATION` to `true` in `src/lib/feature-flags.js`.

The client-side helper `base44.auth.currentUserId()` and the
feature-flag-guarded `owner_id` write in `NewIncident` are already in
place.
