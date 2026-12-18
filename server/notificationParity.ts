/** Preserve SQL's monotonic notification acknowledgements when comparing or syncing a snapshot. */
export function mergeNotificationReadState(incoming: any, persisted: any): any {
  if (!incoming || !persisted) return incoming;
  const result = { ...incoming };
  for (const key of ['readBy', 'acknowledgedBy']) {
    const values = [
      ...(Array.isArray(persisted[key]) ? persisted[key] : []),
      ...(Array.isArray(incoming[key]) ? incoming[key] : [])
    ];
    if (values.length) result[key] = Array.from(new Set(values.map(value => String(value))));
  }
  if (persisted.read === true) result.read = true;
  return result;
}
