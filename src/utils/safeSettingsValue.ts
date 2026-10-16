/** Trim settings text without crashing on legacy values saved with another shape. */
export const safeSettingsValue = (value: unknown): any =>
  typeof value === 'string' ? value.trim() : value ?? '';
