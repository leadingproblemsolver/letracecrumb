import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { timeAgo, formatDuration } from '@/lib/suggestions';
import { fingerprintSymptom, computeSymptomFingerprint } from '@/lib/fingerprint';
import { ArrowLeft, Circle } from 'lucide-react';
import SuggestionsBox from '@/components/SuggestionsBox';
import EventTimeline from '@/components/EventTimeline';
import AddEventForm from '@/components/AddEventForm';
import ResolveControls from '@/components/ResolveControls';
import DivergenceSignal from '@/components/DivergenceSignal';
import ColdStartRepair from '@/components/ColdStartRepair';
import SimilarIncidents from '@/components/SimilarIncidents';

export default function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [incident, setIncident] = useState(null);
  const [events, setEvents] = useState([]);
  const [patterns, setPatterns] = useState([]);
  const [suggestionsShown, setSuggestionsShown] = useState([]);
  const [suggestionsReady, setSuggestionsReady] = useState(false);
  const [similarIncidents, setSimilarIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [preFillValue, setPreFillValue] = useState(null);

  const load = useCallback(async () => {
    const incRows = await base44.entities.Incident.filter({ id });

    if (!incRows || incRows.length === 0) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const inc = incRows[0];
    const [evts, pats, allIncidents] = await Promise.all([
      base44.entities.IncidentEvent.filter({ incident_id: id }),
      base44.entities.Pattern.filter({ service: inc.service }, { limit: 100 }),
      base44.entities.Incident.list('-created_date', 200),
    ]);

    setIncident(inc);
    setEvents(evts.sort((a, b) => a.step_order - b.step_order));
    setPatterns(pats);
    const currentTokens = inc.symptom_fingerprint_tokens || computeSymptomFingerprint(inc.symptom);
    const fpText = Array.isArray(currentTokens) ? currentTokens.join(' ') : (inc.symptom_fingerprint || fingerprintSymptom(inc.symptom));
    const similar = (allIncidents || [])
      .filter(row => row.id !== inc.id && row.service === inc.service)
      .map(row => {
        const rowFp = row.symptom_fingerprint || '';
        const overlap = rowFp ? rowFp.split(/\s+/) : [];
        return { ...row, overlapScore: overlap.length ? overlap.length / Math.max(fpText.split(/\s+/).length, overlap.length) : 0 };
      })
      .sort((a, b) => b.overlapScore - a.overlapScore)
      .slice(0, 5);
    setSimilarIncidents(similar);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Poll every 10 seconds while active
  useEffect(() => {
    if (!incident || incident.status !== 'active') return;
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, [incident, load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 bg-card border border-border animate-pulse" />
        <div className="h-24 bg-card border border-border animate-pulse" />
        <div className="h-48 bg-card border border-border animate-pulse" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="text-center py-20">
        <p className="font-mono text-sm text-muted-foreground mb-4">Incident not found.</p>
        <Link to="/" className="font-mono text-xs text-primary uppercase tracking-wider hover:underline">
          Back to all incidents
        </Link>
      </div>
    );
  }

  const isActive = incident.status === 'active';
  const sortedEvents = [...events].sort((a, b) => a.step_order - b.step_order);
  const firstEvent = sortedEvents[0];
  const topSuggestion = suggestionsShown[0]?.action || null;
  const symptomFingerprint = incident.symptom_fingerprint || fingerprintSymptom(incident.symptom);

  return (
    <div>
      {/* Back */}
      <Link
        to="/"
        className="flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-8 uppercase tracking-wider"
      >
        <ArrowLeft className="w-3 h-3" />
        All Incidents
      </Link>

      {/* Section 1: Incident Header */}
      <div className="border border-border bg-card p-5 mb-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <Circle
              className={`w-2 h-2 fill-current flex-shrink-0 mt-0.5 ${
                isActive ? 'text-amber-400' : 'text-green-500'
              }`}
            />
            <h1 className="font-mono text-lg font-medium text-foreground">
              {incident.service}
            </h1>
            <span className={`font-mono text-xs px-2 py-0.5 ${
              isActive
                ? 'bg-amber-400/10 text-amber-400'
                : 'bg-green-500/10 text-green-500'
            }`}>
              {incident.status}
            </span>
          </div>
          <div className="text-right text-xs font-mono text-muted-foreground">
            <div>Started {timeAgo(incident.created_date)}</div>
            {!isActive && incident.resolved_at && (
              <div className="mt-0.5">
                TTR: {formatDuration(incident.created_date, incident.resolved_at)}
              </div>
            )}
          </div>
        </div>

        <p className="font-mono text-sm text-foreground/80 leading-relaxed mb-4">
          {incident.symptom}
        </p>

        {!isActive && (
          <div className={`flex items-center gap-2 px-3 py-2 border text-xs font-mono ${
            incident.outcome === 'success'
              ? 'border-green-500/30 bg-green-500/5 text-green-500'
              : 'border-red-500/30 bg-red-500/5 text-red-500'
          }`}>
            Resolved as <span className="font-medium uppercase ml-1">{incident.outcome}</span>
            {incident.resolved_at && (
              <span className="text-muted-foreground ml-auto">
                {timeAgo(incident.resolved_at)}
              </span>
            )}
          </div>
        )}

        {/* Divergence — only on resolved */}
        {!isActive && <DivergenceSignal events={events} />}

        {/* P3 — Cold-start repair (active + stale only) */}
        {isActive && <ColdStartRepair incident={incident} onRepaired={load} />}
      </div>

      {/* Section 2: Suggestions */}
      <SuggestionsBox
        symptom={incident.symptom}
        service={incident.service}
        symptomFingerprint={symptomFingerprint}
        patterns={patterns}
        onSuggestionClick={setPreFillValue}
        onReady={list => {
          setSuggestionsShown(list);
          setSuggestionsReady(true);
        }}
        hasEvents={events.length > 0}
      />

      <SimilarIncidents incidents={similarIncidents} />

      {/* Section 3: Event Timeline */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <span className="font-mono text-xs text-muted-foreground uppercase tracking-wider">
            Decision Trace
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            {sortedEvents.length} {sortedEvents.length === 1 ? 'step' : 'steps'}
          </span>
        </div>
        <EventTimeline events={events} />
      </div>

      {/* Section 4 & 5: Active incident controls */}
      {isActive && (
        <>
          <div className="border-t border-border pt-6 mb-6">
            <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-3">
              Log Action
            </div>
            <AddEventForm
              incidentId={id}
              isFirstEvent={events.length === 0}
              topSuggestion={topSuggestion}
              suggestionsShown={suggestionsShown}
              suggestionsReady={suggestionsReady}
              onEventAdded={load}
              onPreFillValueChange={setPreFillValue}
              preFillValue={preFillValue}
              initialStepOrder={events.length + 1}
              currentStepCount={incident.step_count ?? sortedEvents.length}
            />
          </div>

          <div className="border-t border-border pt-6">
            <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-3">
              Resolve Incident
            </div>
            <ResolveControls
              incidentId={id}
              service={incident.service}
              firstEvent={firstEvent}
              patterns={patterns}
              symptomFingerprint={symptomFingerprint}
              isTest={incident.is_test === true}
              onResolved={load}
            />
          </div>
        </>
      )}
    </div>
  );
}