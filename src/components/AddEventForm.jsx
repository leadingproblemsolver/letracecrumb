import { useState, useEffect, useRef } from 'react';
import { toast } from '@/components/ui/use-toast';
import { base44 } from '@/api/base44Client';
import { FEATURE_FLAGS } from '@/lib/feature-flags';
import { Loader2 } from 'lucide-react';

/**
 * @param {{
 *  incidentId: string,
 *  isFirstEvent: boolean,
 *  topSuggestion?: string | null,
 *  suggestionsShown?: Array<any>,
 *  suggestionsReady?: boolean,
 *  onEventAdded: () => void,
 *  onPreFillValueChange?: (value: string | null) => void,
 *  preFillValue?: string | null,
 *  initialStepOrder?: number,
 *  currentStepCount?: number,
 * }} props
 */
export default function AddEventForm({
  incidentId,
  isFirstEvent,
  topSuggestion,
  suggestionsShown = [],
  suggestionsReady = true,
  onEventAdded,
  onPreFillValueChange,
  preFillValue,
  initialStepOrder = 1,
  currentStepCount = 0,
}) {
  const [message, setMessage] = useState('');
  const [reasoningNote, setReasoningNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  /** @type {import('react').MutableRefObject<HTMLTextAreaElement | null>} */
  const textareaRef = useRef(null);
  const nextStepRef = useRef(initialStepOrder);

  // If the parent's known event count grows beyond our local counter (e.g. on reload),
  // snap forward so we never reuse an existing step_order.
  useEffect(() => {
    if (initialStepOrder > nextStepRef.current) {
      nextStepRef.current = initialStepOrder;
    }
  }, [initialStepOrder]);

  // Update message when preFillValue changes (from suggestion click)
  useEffect(() => {
    if (preFillValue) {
      setMessage(preFillValue);
      if (textareaRef.current) {
        textareaRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        textareaRef.current.focus();
      }
    }
  }, [preFillValue]);

  const placeholder = isFirstEvent
    ? 'What is the first thing you will check?'
    : 'What did you just check or decide?';

  const disabled = submitting || !message.trim() || (isFirstEvent && !suggestionsReady);

  /** @param {import('react').FormEvent<HTMLFormElement>} e */
  async function handleSubmit(e) {
    e.preventDefault();
    if (!message.trim()) return;

    setSubmitting(true);

    const stepOrder = nextStepRef.current;

    /** @type {Record<string, any>} */
    const payload = {
      incident_id: incidentId,
      message: message.trim(),
      step_order: stepOrder,
      event_type: 'message',
    };

    if (isFirstEvent && topSuggestion) {
      payload.suggested_action = topSuggestion;
      payload.suggestions_shown = Array.isArray(suggestionsShown) ? suggestionsShown : [];
      if (reasoningNote.trim()) {
        payload.reasoning_note = reasoningNote.trim();
      }
    }

    // T-12: stamp logger when P2 user isolation is on. The DB also defaults
    // logged_by to auth.uid(), so this is belt-and-braces.
    if (FEATURE_FLAGS.P2_USER_ISOLATION) {
      try {
        const uid = await base44.auth.currentUserId();
        if (uid) payload.logged_by = uid;
      } catch {
        // non-fatal — DB default will fill in
      }
    }

    try {
      await base44.entities.IncidentEvent.create(payload);

      // T-07: client-side denormalized step_count, monotonic write only.
      // The DB trigger already does GREATEST(step_count, NEW.step_order),
      // so we only need to write when our value is strictly greater than
      // the parent's last-known value to avoid regressing it on a race.
      if (stepOrder > currentStepCount) {
        try {
          await base44.entities.Incident.update(incidentId, { step_count: stepOrder });
        } catch (err) {
          // The trigger has already corrected the counter — log only.
          console.error('Failed to update incident.step_count', err);
        }
      }

      nextStepRef.current = stepOrder + 1;
      setMessage('');
      setReasoningNote('');

      if (onPreFillValueChange) {
        onPreFillValueChange(null);
      }

      onEventAdded();
    } catch (err) {
      console.error('Failed to log incident event', err);
      toast({ description: 'Failed to log action — try again' });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitFromShortcut() {
    if (!message.trim()) return;
    if (submitting) return;
    setSubmitting(true);

    const stepOrder = nextStepRef.current;
    /** @type {Record<string, any>} */
    const payload = {
      incident_id: incidentId,
      message: message.trim(),
      step_order: stepOrder,
      event_type: 'message',
    };

    if (isFirstEvent && topSuggestion) {
      payload.suggested_action = topSuggestion;
      payload.suggestions_shown = Array.isArray(suggestionsShown) ? suggestionsShown : [];
      if (reasoningNote.trim()) {
        payload.reasoning_note = reasoningNote.trim();
      }
    }

    if (FEATURE_FLAGS.P2_USER_ISOLATION) {
      try {
        const uid = await base44.auth.currentUserId();
        if (uid) payload.logged_by = uid;
      } catch {
        // non-fatal — DB default will fill in
      }
    }

    try {
      await base44.entities.IncidentEvent.create(payload);
      if (stepOrder > currentStepCount) {
        try {
          await base44.entities.Incident.update(incidentId, { step_count: stepOrder });
        } catch (err) {
          console.error('Failed to update incident.step_count', err);
        }
      }

      nextStepRef.current = stepOrder + 1;
      setMessage('');
      setReasoningNote('');
      if (onPreFillValueChange) {
        onPreFillValueChange(null);
      }
      onEventAdded();
    } catch (err) {
      console.error('Failed to log incident event', err);
      toast({ description: 'Failed to log action — try again' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <textarea
        ref={textareaRef}
        value={message}
        onChange={e => setMessage(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className="w-full bg-card border border-border px-4 py-3 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-colors resize-none"
        onKeyDown={e => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            if (!disabled) {
              submitFromShortcut();
            }
          }
        }}
      />
      {isFirstEvent && (
        <div>
          <label className="block font-mono text-xs text-muted-foreground mb-2">
            What is your hypothesis? <span className="text-muted-foreground/50">(optional but improves future suggestions)</span>
          </label>
          <textarea
            value={reasoningNote}
            onChange={e => setReasoningNote(e.target.value)}
            placeholder="Share your current hypothesis..."
            rows={2}
            className="w-full bg-card border border-border px-4 py-2 font-mono text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-colors resize-none"
          />
        </div>
      )}
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs text-muted-foreground/40">⌘↵ to submit</span>
        <button
          type="submit"
          disabled={disabled}
          className="flex items-center gap-2 px-4 py-2 bg-accent border border-border text-foreground font-mono text-xs tracking-wider uppercase hover:border-primary hover:text-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" />
              Logging...
            </>
          ) : (
            'Log Action'
          )}
        </button>
      </div>
    </form>
  );
}
