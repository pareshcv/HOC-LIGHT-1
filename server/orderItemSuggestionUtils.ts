export const ORDER_SUGGESTION_CATEGORIES = [
  'Housing',
  'Finish',
  'Strip',
  'SMPS',
  'Chip & PCB',
  'Driver',
  'Extra Item'
] as const;

export type OrderSuggestionCategory = typeof ORDER_SUGGESTION_CATEGORIES[number];

export const ORDER_SUGGESTION_TYPES = [
  ...ORDER_SUGGESTION_CATEGORIES,
  'SKD'
] as const;

export type OrderSuggestionType = typeof ORDER_SUGGESTION_TYPES[number];

export function normalizeOrderSuggestionType(value: unknown): OrderSuggestionType | null {
  const normalized = String(value || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ');

  if (!normalized) return null;
  if (['housing', 'house', 'housing only'].includes(normalized)) return 'Housing';
  if (['finish', 'finished', 'finishing', 'complete', 'full finish'].includes(normalized)) return 'Finish';
  if (['strip', 'strips', 'led strip', 'led strips'].includes(normalized)) return 'Strip';
  if (['smps', 'power supply'].includes(normalized)) return 'SMPS';
  if ([
    'chip & pcb',
    'chip and pcb',
    'chip pcb',
    'chip&pcb',
    'chip',
    'pcb'
  ].includes(normalized)) return 'Chip & PCB';
  if (['driver', 'drivers'].includes(normalized)) return 'Driver';
  if (['extra item', 'extra items', 'extra', 'extras', 'other item', 'other items', 'other', 'others', 'misc', 'miscellaneous'].includes(normalized)) return 'Extra Item';
  if (['skd', 'complete skd'].includes(normalized)) return 'SKD';
  return null;
}

export function normalizeCustomOrderSuggestionCategory(value: unknown): string | null {
  const raw = String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (normalizeOrderSuggestionType(raw) || raw.length < 2 || raw.length > 64) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} &-]{1,63}$/u.test(raw)) return null;
  return raw.replace(/\b\p{L}/gu, letter => letter.toUpperCase());
}

export function isEditableOrderSuggestionCategory(value: unknown): value is OrderSuggestionCategory {
  const normalized = normalizeOrderSuggestionType(value);
  return Boolean(normalized && (ORDER_SUGGESTION_CATEGORIES as readonly string[]).includes(normalized));
}

export function normalizeOrderSuggestionValue(value: unknown): string {
  return String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}

const TOKEN_ALIAS_GROUPS: readonly (readonly string[])[] = [
  ['dnt', 'd&t', 'dt', 'd nt', 'd n t', 'dimmable', 'dimmable and tunable', 'dimmable & tunable', 'dimable', 'dimmible', 'dimmable', 'dimmable', 'tunable', 'tuneable', 'tunabel', 'tuneabel', 'tun', 'dim'],
  ['bk', 'black', 'blk'],
  ['wh', 'white', 'wht'],
  ['g.bk', 'gbk', 'glossy black', 'glossy'],
  ['m.bk', 'mbk', 'matt black', 'matte black'],
  ['rd', 'round', 'rnd'],
  ['sq', 'square', 'sqr'],
  ['cp', 'copper'],
  ['gd', 'gold'],
  ['3k', '3000k', 'ww'],
  ['4k', '4000k', 'nw'],
  ['5k', '5000k'],
  ['6k', '6000k', '6500k', 'cw'],
  ['3in1', '3-in-1'],
  ['philips', 'phillips'],
  ['prm', 'premium'],
  ['i.b', 'ib', 'iceblue'],
  ['cc', 'concealed'],
  ['sf', 'surface'],
  ['mtr', 'meter', 'meters']
];

const TOKEN_ALIAS_MAP = new Map<string, string[]>();
for (const group of TOKEN_ALIAS_GROUPS) {
  for (const term of group) {
    const existing = TOKEN_ALIAS_MAP.get(term) || [];
    for (const candidate of group) {
      if (!existing.includes(candidate)) existing.push(candidate);
    }
    TOKEN_ALIAS_MAP.set(term, existing);
  }
}

function preprocessQueryForTokenizing(raw: string): string {
  return normalizeOrderSuggestionValue(raw)
    .replace(/\b(?:3\s*[- ]?\s*in\s*[- ]?\s*1|three\s+in\s+one)\b/g, '3in1')
    .replace(/\bd\s*(?:&|and|n)?\s*n?\s*t\b/g, 'dnt')
    .replace(/\bdimm?able\s*(?:&|and|n)?\s*(?:tune?able)?\b/g, 'dnt')
    .replace(/\bdimm?ible\b/g, 'dnt')
    .replace(/\btune?able\b/g, 'dnt')
    .replace(/\bd\s*(?:&|and|n)\s*t\b/g, 'd&t')
    .replace(/\bice\s+blue\b/g, 'iceblue')
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:w|watt|watts)\b/g, '$1w')
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:v|volt|volts)\b/g, '$1v')
    .replace(/\b(\d+(?:\.\d+)?)\s*mm\b/g, '$1mm')
    .replace(/\b(\d+(?:\.\d+)?)\s*led\b/g, '$1led')
    .replace(/\b(\d+(?:\.\d+)?)\s*ma\b/g, '$1ma')
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:mtr|mtrs|meter|meters)\b/g, '$1mtr');
}

function getTokenVariants(token: string): string[] {
  const variants = new Set<string>([token]);
  const directAliases = TOKEN_ALIAS_MAP.get(token);
  if (directAliases) {
    for (const alias of directAliases) variants.add(alias);
  }
  const stripped = token.replace(/[.+&/-]/g, '');
  if (stripped && stripped !== token) {
    variants.add(stripped);
    const strippedAliases = TOKEN_ALIAS_MAP.get(stripped);
    if (strippedAliases) {
      for (const alias of strippedAliases) variants.add(alias);
    }
  }
  // Support partial typing of multi-letter aliases like "tuna" -> "tunable" -> "d&t"
  if (token.length >= 3) {
    for (const [aliasKey, group] of TOKEN_ALIAS_MAP.entries()) {
      if (aliasKey.length >= 4 && aliasKey.startsWith(token)) {
        for (const candidate of group) variants.add(candidate);
      }
    }
  }
  return Array.from(variants);
}

function splitCandidateWords(normalizedCandidate: string): string[] {
  const spaceWords = normalizedCandidate.split(/\s+/).filter(Boolean);
  const subWords = normalizedCandidate.split(/[\s+/()*,-]+/).filter(Boolean);
  const dotWords = normalizedCandidate.split(/[\s+/()*.,-]+/).filter(Boolean);
  return Array.from(new Set([...spaceWords, ...subWords, ...dotWords]));
}

function matchSingleToken(
  normalizedCandidate: string,
  candidateWords: string[],
  token: string
): { matched: boolean; score: number; position: number } {
  const variants = getTokenVariants(token);
  let bestScore = -1;
  let bestPosition = Number.MAX_SAFE_INTEGER;

  for (const variant of variants) {
    const isDirect = variant === token;
    const directBonus = isDirect ? 8 : 0;

    // 1. Exact word match (e.g. "209", "12w", "bk", "d&t", "3in1")
    if (candidateWords.includes(variant)) {
      const pos = normalizedCandidate.indexOf(variant);
      const score = 60 + directBonus;
      if (score > bestScore || (score === bestScore && pos < bestPosition)) {
        bestScore = score;
        bestPosition = pos >= 0 ? pos : 0;
      }
      continue;
    }

    // 2. Word-prefix match (e.g. "20" -> "209", "12" -> "12w", "prof" -> "profile")
    let prefixPos = Number.MAX_SAFE_INTEGER;
    for (const word of candidateWords) {
      if (word.startsWith(variant)) {
        const pos = normalizedCandidate.indexOf(word);
        if (pos >= 0 && pos < prefixPos) prefixPos = pos;
      }
    }
    if (prefixPos < Number.MAX_SAFE_INTEGER) {
      const score = 38 + directBonus;
      if (score > bestScore || (score === bestScore && prefixPos < bestPosition)) {
        bestScore = score;
        bestPosition = prefixPos;
      }
      continue;
    }

    // 3. Substring match inside candidate (e.g. "bk" inside "g.bk", "240" inside "240led", "8-12w" matching "12w")
    const subPos = normalizedCandidate.indexOf(variant);
    if (subPos >= 0) {
      const score = 18 + directBonus;
      if (score > bestScore || (score === bestScore && subPos < bestPosition)) {
        bestScore = score;
        bestPosition = subPos;
      }
    }
  }

  return {
    matched: bestScore >= 0,
    score: bestScore >= 0 ? bestScore : 0,
    position: bestPosition
  };
}

/**
 * Fuzzy, order-independent catalog search.
 *
 * Typed words may occur in any order. Each query word is assigned to a distinct
 * candidate word, allowing a small number of inserted, deleted, substituted,
 * or transposed characters. Compact text is also matched against candidate
 * words independently, so a query such as "4kbkgbk12w209" still covers the
 * right candidate even with no spaces and a scrambled word order.
 */
function compactForSuggestionMatch(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en').replace(/[^a-z0-9]/g, '');
}

function canonicalSuggestionToken(value: string): string {
  const raw = value.normalize('NFKC').trim().toLocaleLowerCase('en');
  const compact = compactForSuggestionMatch(raw);
  if (!compact) return '';
  const dntAliases = [
    'dnt', 'dt', 'dim', 'dimmable', 'dimable', 'dimmible', 'dimeable',
    'tunable', 'tuneable', 'tunabel', 'tuneabel', 'tunnable', 'tuneble', 'tunible', 'tun'
  ];
  if (dntAliases.includes(compact)) return 'dnt';
  if (compact.length >= 3 && dntAliases.some(alias =>
    alias.startsWith(compact) ||
    editDistance(compact, alias) <= Math.min(2, allowedTokenEdits(compact, alias))
  )) return 'dnt';
  if (compact === 'threeinone' || compact === '3in1' || compact === '3inone') return '3in1';

  const aliases = TOKEN_ALIAS_MAP.get(raw) || TOKEN_ALIAS_MAP.get(compact);
  if (aliases?.length) {
    const canonical = compactForSuggestionMatch(aliases[0]);
    if (canonical) return canonical;
  }
  return compact;
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a) return b.length;
  if (!b) return a.length;
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  let beforePrevious: number[] | null = null;
  for (let i = 1; i <= a.length; i++) {
    const current = new Array<number>(b.length + 1);
    current[0] = i;
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      if (
        beforePrevious && i > 1 && j > 1 &&
        a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
      ) {
        current[j] = Math.min(current[j], beforePrevious[j - 2] + 1);
      }
    }
    beforePrevious = previous;
    for (let j = 0; j <= b.length; j++) previous[j] = current[j];
  }
  return previous[b.length];
}

function allowedTokenEdits(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  if (longest <= 3) return 1;
  if (longest <= 7) return 2;
  return 3;
}

function scoreSuggestionToken(queryToken: string, candidateToken: string): number {
  const query = canonicalSuggestionToken(queryToken);
  const candidate = canonicalSuggestionToken(candidateToken);
  if (!query || !candidate) return 0;
  if (query === candidate) return 100;
  if (candidate.startsWith(query) || query.startsWith(candidate)) {
    return 82 - Math.abs(candidate.length - query.length) * 2;
  }
  const distance = editDistance(query, candidate);
  if (distance <= allowedTokenEdits(query, candidate)) {
    return Math.max(28, 78 - distance * 16 - Math.abs(candidate.length - query.length) * 3);
  }
  // Short color abbreviations such as BK should also find G.BK and M.BK.
  if (query.length >= 2 && candidate.endsWith(query)) return 66;
  return 0;
}

function bestDistinctTokenAssignment(queryTokens: string[], candidateTokens: string[]) {
  const query = queryTokens.map(canonicalSuggestionToken).filter(Boolean);
  const candidate = candidateTokens.map(canonicalSuggestionToken).filter(Boolean);
  const memo = new Map<string, { score: number; matched: number; exact: number }>();
  const visit = (queryIndex: number, usedMask: number): { score: number; matched: number; exact: number } => {
    if (queryIndex >= query.length) return { score: 0, matched: 0, exact: 0 };
    const key = `${queryIndex}:${usedMask}`;
    const cached = memo.get(key);
    if (cached) return cached;
    const skipped = visit(queryIndex + 1, usedMask);
    let best = { ...skipped, score: skipped.score - 18 };
    for (let i = 0; i < candidate.length && i < 30; i++) {
      if (usedMask & (1 << i)) continue;
      const score = scoreSuggestionToken(query[queryIndex], candidate[i]);
      if (score <= 0) continue;
      const rest = visit(queryIndex + 1, usedMask | (1 << i));
      const option = {
        score: rest.score + score,
        matched: rest.matched + 1,
        exact: rest.exact + (query[queryIndex] === candidate[i] ? 1 : 0)
      };
      if (option.score > best.score || (option.score === best.score && option.matched > best.matched)) best = option;
    }
    memo.set(key, best);
    return best;
  };
  return visit(0, 0);
}

function compactUnorderedMatch(query: string, candidateTokens: string[]): { score: number; matched: number; remaining: number } {
  let remaining = compactForSuggestionMatch(preprocessQueryForTokenizing(query));
  if (!remaining) return { score: 0, matched: 0, remaining: 0 };
  let score = 0;
  let matched = 0;
  const tokens = candidateTokens
    .map(canonicalSuggestionToken)
    .filter(token => token.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const token of tokens) {
    const maxEdits = allowedTokenEdits(token, token);
    let best: { start: number; end: number; distance: number } | null = null;
    const minLength = Math.max(2, token.length - maxEdits);
    const maxLength = Math.min(remaining.length, token.length + maxEdits);
    for (let length = minLength; length <= maxLength; length++) {
      for (let start = 0; start + length <= remaining.length; start++) {
        const distance = editDistance(token, remaining.slice(start, start + length));
        if (distance > maxEdits) continue;
        if (!best || distance < best.distance || (distance === best.distance && length > best.end - best.start)) {
          best = { start, end: start + length, distance };
        }
      }
    }
    if (!best) continue;
    score += Math.max(24, 76 - best.distance * 16);
    matched++;
    remaining = remaining.slice(0, best.start) + remaining.slice(best.end);
  }
  return { score, matched, remaining: remaining.length };
}

function candidateTokens(value: string): string[] {
  return preprocessQueryForTokenizing(normalizeOrderSuggestionValue(value))
    .split(/\s+/)
    .map(token => token.trim())
    .filter(Boolean);
}

function candidateModelId(value: string): string {
  const firstToken = String(value || '').normalize('NFKC').trim().split(/\s+/)[0] || '';
  const model = compactForSuggestionMatch(firstToken);
  return /^(?:[a-z]{1,3})?\d{3,}[a-z]?$/.test(model) ? model : '';
}

function candidateWattageRanges(value: string): Set<string> {
  const normalized = preprocessQueryForTokenizing(normalizeOrderSuggestionValue(value));
  const ranges = new Set<string>();
  const pattern = /\b(\d{1,3}(?:\.\d+)?)\s*-\s*(\d{1,3}(?:\.\d+)?)\s*w\b/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(normalized)) !== null) {
    ranges.add(`${match[1]}-${match[2]}`);
  }
  return ranges;
}

function candidateWattages(value: string): Set<string> {
  const watts = new Set(candidateTokens(value)
    .map(token => canonicalSuggestionToken(token))
    .filter(token => /^\d{1,3}(?:\.\d+)?w$/.test(token))
    .map(token => token.replace(/w$/, '')));
  // A range such as 4-7W is searchable by either endpoint. The range itself
  // remains available separately so an explicitly typed range can be exact.
  for (const range of candidateWattageRanges(value)) {
    const [minimum, maximum] = range.split('-');
    watts.add(minimum);
    watts.add(maximum);
  }
  return watts;
}

const EXCLUSIVE_SUGGESTION_VARIANTS: readonly (readonly string[])[] = [
  ['finish', 'bare'],
  ['hpf', 'lpf']
];

function matchesExplicitSuggestionVariant(
  candidate: string,
  queryTokens: string[],
  candidates: readonly string[]
): boolean {
  const query = new Set(queryTokens.map(canonicalSuggestionToken));
  const candidateTokens = new Set(candidateCanonicalTokens(candidate));
  for (const group of EXCLUSIVE_SUGGESTION_VARIANTS) {
    const requested = group.filter(variant => query.has(variant));
    if (requested.length !== 1) continue;
    const [variant] = requested;
    // Apply a hard discriminator only when it is an exact catalog word. A
    // typo such as DPF still uses fuzzy matching and can show nearby choices.
    if (!candidates.some(value => candidateCanonicalTokens(value).includes(variant))) continue;
    if (!candidateTokens.has(variant)) return false;
  }
  return true;
}

function candidateCanonicalTokens(value: string): string[] {
  return candidateTokens(value).map(canonicalSuggestionToken).filter(Boolean);
}

function hasExactDistinctTokenCoverage(queryTokens: string[], candidate: string): boolean {
  const available = candidateCanonicalTokens(candidate);
  for (const token of queryTokens.map(canonicalSuggestionToken).filter(Boolean)) {
    const index = available.indexOf(token);
    if (index < 0) return false;
    available.splice(index, 1);
  }
  return queryTokens.length > 0;
}

function hasRepeatedBlackVariant(queryTokens: string[], candidate: string): boolean {
  const queryBlackCount = queryTokens.filter(token => canonicalSuggestionToken(token) === 'bk').length;
  if (queryBlackCount < 2) return true;
  const candidateTokens = candidateCanonicalTokens(candidate);
  // Two typed BK tokens describe the base BK plus one BK family finish.
  return candidateTokens.includes('bk') &&
    (candidateTokens.includes('gbk') || candidateTokens.includes('mbk'));
}

function findExactColorTemperatureAnchor(
  query: string,
  queryTokens: string[],
  modelAnchor: string | null,
  wattageAnchor: string | null,
  candidates: readonly string[]
): string | null {
  const catalogTemperatures = new Set(candidates.flatMap(value =>
    candidateCanonicalTokens(value).filter(token => /^(?:3k|4k|5k|6k)$/.test(token))
  ));
  const requestedTemperatures = new Set(queryTokens
    .map(canonicalSuggestionToken)
    .filter(token => /^(?:3k|4k|5k|6k)$/.test(token) && catalogTemperatures.has(token)));

  // Also recognize a temperature inside joined input such as 20912wbkbk4k.
  let compact = compactForSuggestionMatch(query);
  if (modelAnchor) compact = compact.replace(modelAnchor, '');
  if (wattageAnchor) compact = compact.replace(new RegExp(wattageAnchor + 'w?'), '');
  for (const temperature of catalogTemperatures) {
    if (compact.includes(temperature)) requestedTemperatures.add(temperature);
  }
  return requestedTemperatures.size === 1 ? Array.from(requestedTemperatures)[0] : null;
}

function tokenizeCompactRemainder(value: string, candidates: readonly string[]): string[] | null {
  const compact = compactForSuggestionMatch(value);
  if (!compact) return [];

  const vocabulary = new Set<string>();
  for (const alias of TOKEN_ALIAS_MAP.keys()) {
    const token = compactForSuggestionMatch(alias);
    if (token.length >= 2) vocabulary.add(token);
  }
  for (const candidate of candidates) {
    for (const token of candidateTokens(candidate)) {
      const compactToken = compactForSuggestionMatch(token);
      if (compactToken.length >= 2) vocabulary.add(compactToken);
      const canonical = canonicalSuggestionToken(token);
      if (canonical.length >= 2) vocabulary.add(canonical);
    }
  }

  const words = Array.from(vocabulary).sort((a, b) => b.length - a.length || a.localeCompare(b));
  const memo = new Map<number, string[] | null>();
  const splitAt = (index: number): string[] | null => {
    if (index === compact.length) return [];
    if (memo.has(index)) return memo.get(index) || null;
    for (const word of words) {
      if (!compact.startsWith(word, index)) continue;
      const rest = splitAt(index + word.length);
      if (rest) {
        const result = [word, ...rest];
        memo.set(index, result);
        return result;
      }
    }
    memo.set(index, null);
    return null;
  };
  return splitAt(0);
}

function buildCompactQueryTokens(
  query: string,
  modelAnchor: string | null,
  wattageAnchor: string | null,
  colorTemperatureAnchor: string | null,
  candidates: readonly string[]
): string[] | null {
  let compact = compactForSuggestionMatch(query);
  const anchors: string[] = [];
  if (modelAnchor && compact.includes(modelAnchor)) {
    compact = compact.replace(modelAnchor, '');
    anchors.push(modelAnchor);
  }
  if (wattageAnchor) {
    const wattToken = `${wattageAnchor}w`;
    const before = compact;
    compact = compact.replace(wattToken, '').replace(wattageAnchor, '');
    if (compact !== before) anchors.push(wattToken);
  }
  if (colorTemperatureAnchor && compact.includes(colorTemperatureAnchor)) {
    compact = compact.replace(colorTemperatureAnchor, '');
    anchors.push(colorTemperatureAnchor);
  }
  const remainder = tokenizeCompactRemainder(compact, candidates);
  return remainder ? [...anchors, ...remainder] : null;
}

function findExactModelAnchor(query: string, queryTokens: string[], candidates: readonly string[]): string | null {
  const models = Array.from(new Set(candidates.map(candidateModelId).filter(Boolean)));
  if (models.length === 0) return null;
  const tokenSet = new Set(queryTokens.map(compactForSuggestionMatch));
  const compactQuery = compactForSuggestionMatch(query);
  const matches = models.filter(model => {
    if (tokenSet.has(model)) return true;
    let start = compactQuery.indexOf(model);
    while (start >= 0) {
      // In joined input, allow a model code anywhere but don't mistake a
      // three-digit substring inside a longer numeric value for the model.
      if (start === 0 || !/\d/.test(compactQuery[start - 1])) return true;
      start = compactQuery.indexOf(model, start + 1);
    }
    return false;
  });
  if (matches.length === 0) return null;
  matches.sort((a, b) => b.length - a.length || a.localeCompare(b, 'en', { numeric: true }));
  // If two different model IDs are explicitly present, don't guess which one
  // is the requested product. Preserve fuzzy ranking in that ambiguous case.
  return matches.length === 1 || matches[0].length > matches[1].length ? matches[0] : null;
}

function findExactWattageAnchor(
  query: string,
  queryTokens: string[],
  modelAnchor: string | null,
  candidates: readonly string[]
): string | null {
  const direct = new Set<string>();
  let compactQuery = compactForSuggestionMatch(query);
  if (modelAnchor) {
    const modelAt = compactQuery.indexOf(modelAnchor);
    if (modelAt >= 0) {
      compactQuery = compactQuery.slice(0, modelAt) + compactQuery.slice(modelAt + modelAnchor.length);
    }
  }

  // Parse wattage after removing the recognized model code. This avoids
  // reading the trailing model digits in joined input like 20912W as 912W.
  const wattPattern = /(\d{1,3})w(?:att|atts)?/g;
  let match: RegExpExecArray | null;
  while ((match = wattPattern.exec(compactQuery)) !== null) direct.add(match[1]);

  const allCandidateWatts = new Set(candidates.flatMap(value => Array.from(candidateWattages(value))));
  if (direct.size === 0) {
    const joinedBareNumber = compactQuery.match(/^\d{1,3}$/)?.[0];
    if (joinedBareNumber && allCandidateWatts.has(joinedBareNumber)) direct.add(joinedBareNumber);
    for (const token of queryTokens) {
      const compact = compactForSuggestionMatch(token);
      if (!/^\d{1,3}(?:\.\d+)?$/.test(compact) || compact === modelAnchor) continue;
      if (allCandidateWatts.has(compact)) direct.add(compact);
    }
  }
  return direct.size === 1 ? Array.from(direct)[0] : null;
}

export function searchSuggestionCandidates(
  candidates: readonly string[],
  rawQuery: unknown,
  limit = Number.POSITIVE_INFINITY
): string[] {
  const normalizedQuery = normalizeOrderSuggestionValue(rawQuery);
  if (normalizedQuery.length < 2) return [];

  const processedQuery = preprocessQueryForTokenizing(normalizedQuery);
  const queryTokens = processedQuery.split(/\s+/).map(token => token.trim()).filter(Boolean);
  const modelAnchor = findExactModelAnchor(processedQuery, queryTokens, candidates);
  const wattageAnchor = findExactWattageAnchor(processedQuery, queryTokens, modelAnchor, candidates);
  const wattageRangeAnchors = new Set<string>();
  const rangePattern = /\b(\d{1,3}(?:\.\d+)?)\s*-\s*(\d{1,3}(?:\.\d+)?)\s*w\b/g;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = rangePattern.exec(processedQuery)) !== null) {
    wattageRangeAnchors.add(`${rangeMatch[1]}-${rangeMatch[2]}`);
  }
  const colorTemperatureAnchor = findExactColorTemperatureAnchor(
    processedQuery, queryTokens, modelAnchor, wattageAnchor, candidates
  );
  const compactQueryTokens = buildCompactQueryTokens(
    processedQuery, modelAnchor, wattageAnchor, colorTemperatureAnchor, candidates
  );
  const matchingQueryTokens = compactQueryTokens || queryTokens;
  const anchoredCandidates = candidates.filter(value => {
    const directTokenMatch = hasExactDistinctTokenCoverage(queryTokens, value);
    if (!directTokenMatch && modelAnchor && candidateModelId(value) !== modelAnchor) return false;
    if (!directTokenMatch && wattageAnchor && !candidateWattages(value).has(wattageAnchor)) return false;
    if (!directTokenMatch && wattageRangeAnchors.size > 0 &&
        !Array.from(wattageRangeAnchors).some(range => candidateWattageRanges(value).has(range))) return false;
    if (!matchesExplicitSuggestionVariant(value, matchingQueryTokens, candidates)) return false;
    if (colorTemperatureAnchor &&
        !candidateCanonicalTokens(value).includes(colorTemperatureAnchor)) return false;
    if (!hasRepeatedBlackVariant(matchingQueryTokens, value)) return false;
    return true;
  });
  const scored: Array<{ value: string; score: number; coverage: number; exact: number; editCost: number }> = [];

  for (const candidateValue of anchoredCandidates) {
    const value = String(candidateValue || '').trim();
    if (!value) continue;
    const words = candidateTokens(value);
    const assignment = bestDistinctTokenAssignment(matchingQueryTokens, words);
    const compact = compactUnorderedMatch(processedQuery, words);
    const queryCount = Math.max(1, matchingQueryTokens.length);
    const tokenCoverage = assignment.matched / queryCount;
    const compactCoverage = compact.matched / Math.max(1, words.filter(word => canonicalSuggestionToken(word).length >= 2).length);
    const exactNormalized = compactForSuggestionMatch(processedQuery) === compactForSuggestionMatch(value);
    const score = assignment.score + compact.score + assignment.exact * 24
      - compact.remaining * 10 + (exactNormalized ? 500 : 0);
    const coverage = Math.max(tokenCoverage, compactCoverage);

    // With separated words, every typed token must map to a distinct catalog
    // token. This prevents BK BK from falling through to BK CP / BK WH simply
    // because the first BK matched. Joined input still uses compact matching.
    const canRequireEveryToken = Boolean(compactQueryTokens) || queryTokens.length > 1;
    const allSeparatedTokensMatched = !canRequireEveryToken || assignment.matched === matchingQueryTokens.length;
    if (allSeparatedTokensMatched &&
        coverage >= 0.34 &&
        (assignment.matched > 0 || compact.matched > 0)) {
      scored.push({ value, score, coverage, exact: assignment.exact, editCost: -score });
    }
  }

  scored.sort((a, b) =>
    b.score - a.score ||
    b.coverage - a.coverage ||
    b.exact - a.exact ||
    a.value.length - b.value.length ||
    a.value.localeCompare(b.value, 'en', { numeric: true })
  );

  const ranked: Array<{ value: string; score: number; coverage: number; strict: boolean }> =
    scored.map(entry => ({ ...entry, strict: true }));
  if (ranked.length < limit) {
    // Fill remaining slots with close category matches when strict model or
    // wattage anchors rejected candidates. Query tokens may appear in any order.
    const strictValues = new Set(ranked.map(entry => normalizeOrderSuggestionValue(entry.value)));
    for (const candidateValue of candidates) {
      const value = String(candidateValue || '').trim();
      if (!value || strictValues.has(normalizeOrderSuggestionValue(value))) continue;
      const compactCandidate = normalizeOrderSuggestionValue(value).replace(/[^a-z0-9]+/g, '');
      const hasLooseSignal = queryTokens.some(token => {
        const compactToken = canonicalSuggestionToken(token);
        return compactToken.length >= 3 && compactCandidate.includes(compactToken);
      });
      if (!hasLooseSignal) continue;
      const words = candidateTokens(value);
      const assignment = bestDistinctTokenAssignment(queryTokens, words);
      const compact = compactUnorderedMatch(processedQuery, words);
      const coverage = Math.max(
        assignment.matched / Math.max(1, queryTokens.length),
        compact.matched / Math.max(1, words.filter(word => canonicalSuggestionToken(word).length >= 2).length)
      );
      if (coverage < 0.34 || (assignment.matched === 0 && compact.matched === 0)) continue;
      if (!matchesExplicitSuggestionVariant(value, queryTokens, candidates)) continue;
      ranked.push({
        value, coverage, strict: false,
        score: assignment.score + compact.score + assignment.exact * 24 - compact.remaining * 10 - 42
      });
    }
  }
  ranked.sort((a, b) => Number(b.strict) - Number(a.strict) || b.score - a.score || b.coverage - a.coverage
    || a.value.length - b.value.length || a.value.localeCompare(b.value, 'en', { numeric: true }));
  return ranked.slice(0, limit).map(entry => entry.value);
}
