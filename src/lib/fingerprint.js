const STOPWORDS = new Set([
  'a','about','above','after','again','against','all','also','am','an','and','any','are','as','at',
  'be','because','been','before','being','below','between','both','but','by','can','cannot','could',
  'did','do','does','doing','down','during','each','either','else','for','from','further','had',
  'has','have','having','he','her','here','hers','herself','him','himself','his','how','i','if',
  'in','into','is','it','its','itself','just','me','more','most','my','myself','no','nor','not',
  'now','of','off','on','once','only','or','other','our','ours','ourselves','out','over','own',
  'same','she','should','so','some','such','than','that','the','their','theirs','them','themselves',
  'then','there','these','they','this','those','through','to','too','under','until','up','very',
  'was','we','were','what','when','where','which','while','who','whom','why','with','would','you',
  'your','yours','yourself','yourselves'
]);

export function canonicalizeService(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .trim()
    .replace(/[\s_\.]+/g, '-')
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function computeSymptomFingerprint(text) {
  if (!text) return [];
  const tokens = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !STOPWORDS.has(t));

  return Array.from(new Set(tokens)).sort();
}

export function computeJaccard(aTokens = [], bTokens = []) {
  const a = new Set(aTokens);
  const b = new Set(bTokens);
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function fingerprintSymptom(text) {
  return computeSymptomFingerprint(text).join(' ');
}

export function tokenize(fp) {
  if (!fp) return new Set();
  return new Set(String(fp).split(/\s+/).filter(Boolean));
}

export function overlapScore(aFp, bFp) {
  return computeJaccard(Array.from(tokenize(aFp)), Array.from(tokenize(bFp)));
}

export function normalizeAction(s) {
  if (s == null) return '';
  return String(s).toLowerCase().trim().replace(/\s+/g, ' ');
}

export function computeDivergenceType(firstAction, suggestionsShown = []) {
  const normalizedAction = normalizeAction(firstAction);
  const suggestions = Array.isArray(suggestionsShown) ? suggestionsShown : [];
  if (suggestions.length === 0 || suggestions.every(s => s?.source === 'HEURISTIC')) {
    return 'no_suggestion_shown';
  }
  if (!normalizedAction) return 'custom_action';
  const matchIndex = suggestions.findIndex(s => normalizeAction(s?.action) === normalizedAction);
  if (matchIndex === 0) return 'accepted_rank_1';
  if (matchIndex === 1) return 'chose_rank_2';
  if (matchIndex === 2) return 'chose_rank_3';
  return 'custom_action';
}