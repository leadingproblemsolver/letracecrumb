import { useMemo, useEffect } from 'react';
import { getSuggestions } from '@/lib/suggestions';
import { computeSymptomFingerprint, overlapScore } from '@/lib/fingerprint';
import { Lightbulb } from 'lucide-react';

/** @param {string | null | undefined} lastSeenAt */
function getRecencyWeight(lastSeenAt) {
  if (!lastSeenAt) return 0.4;
  const diffMs = Date.now() - new Date(lastSeenAt).getTime();
  const days = diffMs / (1000 * 60 * 60 * 24);
  if (days < 30) return 1.0;
  if (days < 90) return 0.8;
  if (days < 180) return 0.6;
  return 0.4;
}

/** @param {number | null | undefined} value */
function roundToNearest5Percent(value) {
  if (value == null) return null;
  const percent = Math.round(value * 100);
  return Math.min(100, Math.max(0, Math.round(percent / 5) * 5));
}

/** @param {number | null | undefined} confidence */
function confidenceBadge(confidence) {
  if (confidence == null) return { label: 'Pattern-based', tone: 'bg-muted text-muted-foreground' };
  if (confidence >= 0.6) return { label: 'High', tone: 'bg-green-500/10 text-green-500' };
  if (confidence >= 0.3) return { label: 'Medium', tone: 'bg-amber-500/10 text-amber-500' };
  return { label: 'Low confidence', tone: 'bg-muted text-muted-foreground' };
}

/**
 * @param {{
 *  symptom: string,
 *  service: string,
 *  symptomFingerprint?: string,
 *  patterns?: Array<any>,
 *  onSuggestionClick?: (value: string) => void,
 *  onReady?: (value: Array<any>) => void,
 *  hasEvents?: boolean,
 * }} props
 */
export default function SuggestionsBox({
  symptom,
  service,
  symptomFingerprint = '',
  patterns = [],
  onSuggestionClick,
  onReady,
  hasEvents,
}) {
  const suggestions = useMemo(() => {
    const resolvedFingerprint = symptomFingerprint || computeSymptomFingerprint(symptom).join(' ');

    const scored = patterns
      .filter(p => p.service === service)
      .map(p => {
        const overlap = overlapScore(resolvedFingerprint, p.symptom_fingerprint || '');
        const success = p.success_count || 0;
        const failure = p.failure_count || 0;
        const rollback = p.rollback_count || 0;
        const laplace = (success + 1) / (success + failure + rollback + 2);
        const recency = getRecencyWeight(p.last_seen_at);
        const confidence = overlap * laplace * recency;
        return {
          rank: 0,
          action: p.first_action,
          source: 'FROM_HISTORY',
          overlap,
          confidence,
          matched_incidents: success + failure + rollback,
          evidence: `jaccard=${overlap.toFixed(2)} laplace=${laplace.toFixed(2)} recency=${recency.toFixed(2)}`,
        };
      })
      .filter(x => x.overlap >= 0.2)
      .sort((a, b) => (b.confidence - a.confidence) || (b.matched_incidents - a.matched_incidents))
      .slice(0, 3)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

    if (scored.length > 0) {
      return scored;
    }

    const heuristics = getSuggestions(symptom).slice(0, 3).map((action, idx) => ({
      rank: idx + 1,
      action,
      source: 'HEURISTIC',
      confidence: null,
      matched_incidents: 0,
      evidence: 'Pattern-based',
    }));

    return heuristics;
  }, [patterns, service, symptom, symptomFingerprint]);

  const hasHistory = suggestions.some(s => s.source === 'FROM_HISTORY');

  useEffect(() => {
    if (onReady) {
      onReady(suggestions);
    }
  }, [onReady, suggestions]);

  return (
    <div className="border border-border bg-card/50 p-4 mb-6">
      <div className="flex items-center gap-2 mb-2">
        <Lightbulb className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="font-mono text-xs text-muted-foreground uppercase tracking-wider">
          {hasHistory ? 'From historical incidents' : 'General heuristics'}
        </span>
      </div>
      {!hasHistory && (
        <div className="mb-3 text-xs font-mono text-muted-foreground/70">
          No history for {service || 'this service'} yet - showing general heuristics.
        </div>
      )}
      <ul className="space-y-1.5">
        {suggestions.map((s, i) => {
          const rounded = roundToNearest5Percent(s.confidence);
          const badge = confidenceBadge(s.confidence);
          return (
          <li
            key={i}
            onClick={() => {
              if (onSuggestionClick) {
                onSuggestionClick(s.action);
              }
            }}
            className="flex items-start gap-2 p-2 cursor-pointer rounded transition-all hover:bg-card/50 hover:border-l-2 hover:border-primary hover:pl-1.5 active:bg-primary/10"
          >
            <span className="font-mono text-xs text-muted-foreground/50 mt-0.5 flex-shrink-0">
              {i + 1}.
            </span>
            <div className="flex-1 space-y-1">
              <span className="font-mono text-xs text-muted-foreground">{s.action}</span>
              <div className="flex items-center gap-2">
                <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${badge.tone}`}>
                  {s.source === 'HEURISTIC' ? 'HEURISTIC' : 'FROM_HISTORY'}
                </span>
                <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${badge.tone}`}>
                  {s.source === 'HEURISTIC'
                    ? 'Pattern-based'
                    : `${rounded ?? 0}%`}
                </span>
              </div>
            </div>
          </li>
        );})}
      </ul>
      {!hasEvents && (
        <div className="mt-3 pt-3 border-t border-border/30 font-mono text-xs text-muted-foreground/50">
          ↑ Click a suggestion to pre-fill your first action
        </div>
      )}
    </div>
  );
}