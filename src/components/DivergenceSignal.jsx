import { normalizeAction } from '@/lib/fingerprint';

export default function DivergenceSignal({ events }) {
  const firstEvent = [...events].sort((a, b) => a.step_order - b.step_order)[0];
  if (!firstEvent || !firstEvent.suggested_action) return null;

  const suggested = firstEvent.suggested_action;
  const actual = firstEvent.message;
  const diverged = normalizeAction(suggested) !== normalizeAction(actual);

  return (
    <div className="border border-border/50 bg-card/30 p-3 mt-4">
      <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-2">
        Divergence signal
      </div>
      {!diverged ? (
        <p className="font-mono text-xs text-muted-foreground">
          First action matched suggestion.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="font-mono text-xs text-muted-foreground/50 mb-1">Suggested</div>
            <p className="font-mono text-xs text-muted-foreground">{suggested}</p>
          </div>
          <div>
            <div className="font-mono text-xs text-muted-foreground/50 mb-1">Actual</div>
            <p className="font-mono text-xs text-foreground">{actual}</p>
          </div>
        </div>
      )}
    </div>
  );}
