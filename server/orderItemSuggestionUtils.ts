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
  if (['extra item', 'extra items', 'extra', 'extras'].includes(normalized)) return 'Extra Item';
  if (['skd', 'complete skd'].includes(normalized)) return 'SKD';
  return null;
}

export function isEditableOrderSuggestionCategory(value: unknown): value is OrderSuggestionCategory {
  const normalized = normalizeOrderSuggestionType(value);
  return Boolean(normalized && (ORDER_SUGGESTION_CATEGORIES as readonly string[]).includes(normalized));
}

export function normalizeOrderSuggestionValue(value: unknown): string {
  return String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}

const TOKEN_ALIAS_GROUPS: readonly (readonly string[])[] = [
  ['d&t', 'dt', 'dnt', 'tunable', 'tuneable', 'tun', 'dim'],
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
    .replace(/\b3\s*[- ]?\s*in\s*[- ]?\s*1\b/g, '3in1')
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
 * Order-independent, multi-token suggestion search with domain synonym support.
 * Matches suggestions containing every typed word in any order, while ranking
 * exact/prefix/in-order matches highest.
 */
export function searchSuggestionCandidates(
  candidates: readonly string[],
  rawQuery: unknown,
  limit = 25
): string[] {
  const normalizedQuery = normalizeOrderSuggestionValue(rawQuery);
  if (normalizedQuery.length < 2) return [];

  const processedQuery = preprocessQueryForTokenizing(normalizedQuery);
  const queryTokens = processedQuery.split(/\s+/).map(t => t.trim()).filter(Boolean);
  if (queryTokens.length === 0) return [];

  // Also extract raw alphanumeric chunks from query if user typed without spaces (e.g. "20912wbk" -> ["209", "12", "w", "bk"] or similar)
  const rawClean = normalizedQuery.replace(/[\s+/()*.,-]+/g, '');

  const scored: Array<{ value: string; score: number; firstPos: number }> = [];

  for (const candidate of candidates) {
    const normCandidate = normalizeOrderSuggestionValue(candidate);
    if (!normCandidate) continue;
    const candidateWords = splitCandidateWords(normCandidate);
    const candidateWordCounts = new Map<string, number>();
    for (const w of candidateWords) {
      candidateWordCounts.set(w, (candidateWordCounts.get(w) || 0) + 1);
    }
    const candidateConcatenated = normCandidate.replace(/[\s+/()*.,-]+/g, '');

    let allMatched = true;
    let totalScore = 0;
    let prevPos = -1;
    let inOrderCount = 0;
    let firstPos = Number.MAX_SAFE_INTEGER;

    // Count required occurrences of each token or its variants in queryTokens
    const queryTokenVariantCounts = new Map<string, number>();
    for (const t of queryTokens) {
      const canonicalKey = getTokenVariants(t)[0] || t;
      queryTokenVariantCounts.set(canonicalKey, (queryTokenVariantCounts.get(canonicalKey) || 0) + 1);
    }

    // If query was typed without spaces (e.g. "20912wbkbk"), also permit subsequence / substring matching of alphanumeric chunks
    let concatenatedMatchBonus = 0;
    if (candidateConcatenated.includes(rawClean)) {
      concatenatedMatchBonus += 400;
    } else {
      // Check if all individual query tokens (or their variants / prefixes) appear as substrings or word prefixes in candidateConcatenated in order
      let lastIdx = -1;
      let sequenceMatched = true;
      for (const t of queryTokens) {
        const variants = getTokenVariants(t);
        let found = false;
        for (const v of variants) {
          const cleanV = v.replace(/[\s+/()*.,-]+/g, '');
          const idx = candidateConcatenated.indexOf(cleanV, lastIdx + 1);
          if (idx >= 0) {
            lastIdx = idx;
            found = true;
            break;
          }
        }
        if (!found) {
          // Try loose substring anywhere
          const looseFound = variants.some(v => candidateConcatenated.includes(v.replace(/[\s+/()*.,-]+/g, '')));
          if (!looseFound) {
            sequenceMatched = false;
            break;
          }
        }
      }
      if (sequenceMatched) {
        concatenatedMatchBonus += 200;
      }
    }

    for (const [canonicalToken, requiredCount] of queryTokenVariantCounts.entries()) {
      const match = matchSingleToken(normCandidate, candidateWords, canonicalToken);
      const variants = getTokenVariants(canonicalToken);
      const totalCandidateOccurrences = variants.reduce((sum, v) => sum + (candidateWordCounts.get(v) || 0), 0);

      if (!match.matched && totalCandidateOccurrences < requiredCount) {
        const concatMatch = variants.some(v => candidateConcatenated.includes(v.replace(/[\s+/()*.,-]+/g, '')));
        if (!concatMatch && concatenatedMatchBonus === 0) {
          allMatched = false;
          break;
        } else {
          totalScore += 20 * requiredCount;
          if (firstPos === Number.MAX_SAFE_INTEGER) firstPos = 0;
        }
      } else {
        const baseScore = match.matched ? match.score : 20;
        totalScore += baseScore * requiredCount;
        if (match.matched) {
          if (match.position < firstPos) firstPos = match.position;
          if (match.position >= prevPos) {
            inOrderCount++;
            prevPos = match.position;
          }
        }
        if (totalCandidateOccurrences >= requiredCount) {
          totalScore += 40 * requiredCount;
        }
      }
    }

    if (!allMatched && concatenatedMatchBonus === 0) continue;

    totalScore += concatenatedMatchBonus;

    if (normCandidate === normalizedQuery || normCandidate === processedQuery) {
      totalScore += 1000;
    } else if (normCandidate.startsWith(normalizedQuery) || normCandidate.startsWith(processedQuery)) {
      totalScore += 500;
    } else if (normCandidate.includes(normalizedQuery) || normCandidate.includes(processedQuery)) {
      totalScore += 280;
    }

    if (queryTokens.length > 1 && inOrderCount === queryTokens.length) {
      totalScore += 110;
    }

    scored.push({
      value: candidate,
      score: totalScore,
      firstPos: firstPos === Number.MAX_SAFE_INTEGER ? 9999 : firstPos
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.firstPos !== b.firstPos) return a.firstPos - b.firstPos;
    if (a.value.length !== b.value.length) return a.value.length - b.value.length;
    return a.value.localeCompare(b.value, 'en', { numeric: true });
  });

  return scored.slice(0, limit).map(entry => entry.value);
}
