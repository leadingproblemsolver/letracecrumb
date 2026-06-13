import { timeAgo, formatDuration } from '@/lib/suggestions';

/**
 * @param {{ incidents?: Array<any> }} props
 */
export default function SimilarIncidents({ incidents = [] }) {
  if (!incidents || incidents.length === 0) {
    return (
      <div className="border border-border bg-card/30 p-4 mb-6">
        <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-2">
          Similar incidents
        </div>
        <div className="font-mono text-xs text-muted-foreground/70">
          No similar incidents found for this service.
        </div>
      </div>
    );
  }

  return (
    <div className="border border-border bg-card/30 p-4 mb-6">
      <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-3">
        Similar incidents
      </div>
      <div className="space-y-2">
        {incidents.map((incident) => (
          <div key={incident.id} className="border border-border/40 bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <div className="font-mono text-xs text-foreground">
                {incident.symptom}
              </div>
              <div className="font-mono text-[10px] text-muted-foreground">
                {timeAgo(incident.created_date)}
              </div>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Outcome:
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {incident.outcome || 'active'}
              </span>
              {incident.resolved_at && (
                <span className="font-mono text-[10px] text-muted-foreground/60">
                  TTR {formatDuration(incident.created_date, incident.resolved_at)}
                </span>
              )}
              {incident.first_action && (
                <span className="font-mono text-[10px] text-muted-foreground/60">
                  First action: {incident.first_action}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}