import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getArtifactByIncidentId } from '@/lib/artifactClient';
import { ArrowLeft, Copy, CheckCircle, XCircle } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

export default function IncidentReport() {
  const { id } = useParams();
  const { toast } = useToast();
  const [artifact, setArtifact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!id) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      const art = await getArtifactByIncidentId(id);
      if (art) {
        setArtifact(art);
      } else {
        setNotFound(true);
      }
      setLoading(false);
    };

    load();
  }, [id]);

  const handleCopyMarkdown = () => {
    if (artifact?.markdown_export) {
      navigator.clipboard.writeText(artifact.markdown_export);
      toast({
        description: 'Markdown copied to clipboard',
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 bg-card border border-border animate-pulse" />
        <div className="h-64 bg-card border border-border animate-pulse" />
      </div>
    );
  }

  if (notFound || !artifact) {
    return (
      <div className="text-center py-20">
        <p className="font-mono text-sm text-muted-foreground mb-4">
          Report not available yet.
        </p>
        <Link
          to={`/incident/${id}`}
          className="font-mono text-xs text-primary uppercase tracking-wider hover:underline"
        >
          ← Back to incident
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <Link
            to={`/incident/${id}`}
            className="flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-4 uppercase tracking-wider"
          >
            <ArrowLeft className="w-3 h-3" />
            Back to incident
          </Link>
          <h1 className="font-mono text-2xl font-medium text-foreground">
            {artifact.service}
          </h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleCopyMarkdown}
            className="flex items-center gap-2 px-4 py-2 bg-accent border border-border text-foreground font-mono text-xs tracking-wider uppercase hover:border-primary hover:text-primary transition-all"
          >
            <Copy className="w-3 h-3" />
            Copy Markdown
          </button>
        </div>
      </div>

      {/* Meta Info */}
      <div className="border border-border bg-card p-5 mb-6">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className="font-mono text-xs text-muted-foreground mb-1">Outcome</div>
            <div className={`flex items-center gap-2 font-mono text-sm font-medium ${
              artifact.outcome === 'success' ? 'text-green-500' : 'text-red-500'
            }`}>
              {artifact.outcome === 'success' ? (
                <CheckCircle className="w-4 h-4" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              {artifact.outcome.toUpperCase()}
            </div>
          </div>
          <div>
            <div className="font-mono text-xs text-muted-foreground mb-1">TTR</div>
            <div className="font-mono text-sm font-medium text-foreground">
              {artifact.ttr_minutes} minutes
            </div>
          </div>
          <div>
            <div className="font-mono text-xs text-muted-foreground mb-1">Symptom</div>
            <div className="font-mono text-xs text-foreground/70">
              {artifact.symptom}
            </div>
          </div>
        </div>
      </div>

      {/* Intent vs Reality */}
      <div className="border border-border bg-card p-5 mb-6">
        <h2 className="font-mono text-xs uppercase tracking-wider text-muted-foreground mb-4">
          Intent vs Reality
        </h2>
        <div className="space-y-4">
          <div>
            <div className="font-mono text-xs text-muted-foreground mb-1">First Intention</div>
            <div className="font-mono text-sm text-foreground bg-card/50 border border-border p-3">
              {artifact.first_intention || 'Not captured'}
            </div>
          </div>
          <div>
            <div className="font-mono text-xs text-muted-foreground mb-1">Suggestion Shown</div>
            <div className="font-mono text-sm text-foreground/70 bg-card/50 border border-border p-3">
              {artifact.suggestion_shown || '—'}
            </div>
          </div>
          {artifact.diverged ? (
            <div className="border-l-2 border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <div>
                <div className="font-mono text-xs text-muted-foreground mb-1">Suggested</div>
                <div className="font-mono text-sm text-foreground">{artifact.suggestion_shown}</div>
              </div>
              <div>
                <div className="font-mono text-xs text-muted-foreground mb-1">Actual First Action</div>
                <div className="font-mono text-sm text-foreground">{artifact.actual_first_action}</div>
              </div>
              <div className="font-mono text-xs text-amber-500 font-medium">
                ⚠ Divergence detected
              </div>
            </div>
          ) : (
            <div className="font-mono text-xs text-muted-foreground/50 p-3">
              First action matched suggestion.
            </div>
          )}
        </div>
      </div>

      {/* Diagnostic Sequence */}
      <div className="border border-border bg-card p-5 mb-6">
        <h2 className="font-mono text-xs uppercase tracking-wider text-muted-foreground mb-4">
          Diagnostic Sequence
        </h2>
        <div className="space-y-2">
          {Array.isArray(artifact.event_sequence) && artifact.event_sequence.map((event, idx) => (
            <div key={idx} className="flex gap-3 text-xs">
              <div className="font-mono font-medium text-muted-foreground flex-shrink-0 w-8">
                [{event.step}]
              </div>
              <div className="flex-1">
                <div className="font-mono text-sm text-foreground">{event.message}</div>
                <div className="font-mono text-xs text-muted-foreground/50 mt-0.5">
                  {event.timestamp}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Root Cause */}
      <div className="border border-border bg-card p-5 mb-6">
        <h2 className="font-mono text-xs uppercase tracking-wider text-muted-foreground mb-3">
          Root Cause
        </h2>
        <div className="font-mono text-sm text-foreground/80">
          {artifact.root_cause_note || 'Not captured'}
        </div>
      </div>

      {/* Pattern Reinforcement */}
      <div className="border border-border/50 bg-card/30 p-5 mb-6">
        <div className="flex items-start gap-2">
          <div className="font-mono text-xs text-muted-foreground/50 flex-shrink-0 mt-1">
            ✓
          </div>
          <div className="text-xs font-mono text-muted-foreground/70">
            This incident's first action has been recorded into pattern memory for{' '}
            <span className="text-foreground font-medium">{artifact.service}</span>.
          </div>
        </div>
      </div>

      {/* Raw Markdown (hidden, copyable) */}
      <textarea
        value={artifact.markdown_export}
        readOnly
        className="hidden"
        id="markdown-export"
      />
    </div>
  );
}
