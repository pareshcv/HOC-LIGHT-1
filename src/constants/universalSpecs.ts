/**
 * Universal Specification Standards for HOC Lighting Solution & Lacto Enterprise
 * 
 * Strict universal format across all components, logic engines, catalogue models,
 * cart configurations, and order generation.
 */

export const UNIVERSAL_WATTAGES = [
  '2W',
  '3W',
  '4W',
  '6W',
  '7W',
  '8W',
  '10W',
  '12W',
  '15W',
  '18W',
  '20W',
  '22W',
  '24W',
  '30W',
  '40W',
  '50W'
] as const;

export type UniversalWattage = typeof UNIVERSAL_WATTAGES[number];

export const UNIVERSAL_CCTS = [
  '3K',
  '4K',
  '5K',
  '6K',
  '3 in 1',
  'SMART TUNEABLE'
] as const;

export type UniversalCct = typeof UNIVERSAL_CCTS[number];

export const UNIVERSAL_DRIVERS = [
  'HPF Driver',
  'LPF Driver',
  'Common Driver',
  '3 In 1 DRIVER',
  'SMART DRIVER',
  'Philips Driver',
  'Fulham Drivers',
  'EagleRise Driver',
  'B.A.G Drivers'
] as const;

export type UniversalDriver = typeof UNIVERSAL_DRIVERS[number];

/**
 * Normalizes legacy CCT strings into strict universal CCT options
 */
export function normalizeCct(val: string): UniversalCct | string {
  if (!val) return '3K';
  const clean = val.trim();
  const lower = clean.toLowerCase();

  if (lower.includes('smart') || lower.includes('tuneable') || lower.includes('tunable')) {
    return 'SMART TUNEABLE';
  }
  if (lower.includes('3 in 1') || lower.includes('3-in-1') || lower.includes('three in one') || lower.includes('multi color') || lower.includes('multicolor')) {
    return '3 in 1';
  }
  if (lower.includes('3000k') || lower.includes('warm white') || lower === '3k') {
    return '3K';
  }
  if (lower.includes('4000k') || lower.includes('natural white') || lower.includes('neutral white') || lower === '4k') {
    return '4K';
  }
  if (lower.includes('5000k') || lower.includes('pure white') || lower === '5k') {
    return '5K';
  }
  if (lower.includes('6500k') || lower.includes('6000k') || lower.includes('cool white') || lower.includes('cool day') || lower === '6k') {
    return '6K';
  }

  // Exact match
  const match = UNIVERSAL_CCTS.find(c => c.toLowerCase() === lower);
  return match || clean;
}

/**
 * Normalizes legacy Driver strings into strict universal Driver options
 */
export function normalizeDriver(val: string): UniversalDriver | string {
  if (!val) return 'HPF Driver';
  const clean = val.trim();
  const lower = clean.toLowerCase();

  if (lower.includes('3 in 1') || lower.includes('3-in-1')) {
    return '3 In 1 DRIVER';
  }
  if (lower.includes('smart') || lower.includes('tuneable') || lower.includes('tunable') || lower.includes('dali') || lower.includes('0-10v')) {
    return 'SMART DRIVER';
  }
  if (lower.includes('philips') || lower.includes('xitanium')) {
    return 'Philips Driver';
  }
  if (lower.includes('fulham') || lower.includes('industrial')) {
    return 'Fulham Drivers';
  }
  if (lower.includes('eaglerise') || lower.includes('eagle rise')) {
    return 'EagleRise Driver';
  }
  if (lower.includes('b.a.g') || lower.includes('bag')) {
    return 'B.A.G Drivers';
  }
  if (lower.includes('lpf') || lower.includes('economy') || lower.includes('non-isolated')) {
    return 'LPF Driver';
  }
  if (lower.includes('common') || lower.includes('standard')) {
    return 'Common Driver';
  }
  if (lower.includes('hpf') || lower.includes('ripple-free') || lower.includes('isolated')) {
    return 'HPF Driver';
  }

  const match = UNIVERSAL_DRIVERS.find(d => d.toLowerCase() === lower);
  return match || clean;
}

/**
 * Normalizes legacy Wattage strings into strict universal Wattage options
 */
export function normalizeWattage(val: string): UniversalWattage | string {
  if (!val) return '18W';
  const clean = val.trim().toUpperCase();
  const numMatch = clean.match(/(\d+)/);
  if (numMatch) {
    const candidate = `${numMatch[1]}W` as UniversalWattage;
    if (UNIVERSAL_WATTAGES.includes(candidate)) {
      return candidate;
    }
  }
  return clean;
}
