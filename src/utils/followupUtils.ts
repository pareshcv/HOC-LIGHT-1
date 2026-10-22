export function isValidFollowupDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(value);
  if (!match) return false;
  const date = new Date(match[1] + 'T00:00:00Z');
  return Number.isFinite(Date.parse(value)) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === match[1];
}

export function indianDateKey(value: Date | string = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function isClosedFollowup(status: unknown): boolean {
  return ['COMPLETED', 'DONE', 'CANCELLED', 'CANCELED'].includes(String(status || '').trim().toUpperCase());
}

export function matchesFollowupView(followup: any, view: string, today = indianDateKey()): boolean {
  if (view === 'all') return true;
  if (isClosedFollowup(followup.status) || !isValidFollowupDate(followup.dueDate)) return false;
  const due = followup.dueDate.length === 10 ? followup.dueDate : indianDateKey(followup.dueDate);
  return view === 'overdue' ? due < today : view === 'today' ? due === today : view === 'upcoming' && due > today;
}
