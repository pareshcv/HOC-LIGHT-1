export const ORDER_SUGGESTION_TYPES = ['Finish', 'SKD', 'Housing'] as const;
export type OrderSuggestionType = typeof ORDER_SUGGESTION_TYPES[number];

export function normalizeOrderSuggestionType(value: unknown): OrderSuggestionType | null {
  const normalized = String(value || '').trim().toLowerCase();
  if (['finish', 'finished', 'finishing'].includes(normalized)) return 'Finish';
  if (normalized === 'skd') return 'SKD';
  if (['housing', 'house'].includes(normalized)) return 'Housing';
  return null;
}

export function normalizeOrderSuggestionValue(value: unknown): string {
  return String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}

