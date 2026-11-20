import { useState, useEffect } from 'react';

/**
 * Pipeline Date & Sorting Utilities
 * Ensures robust month filtering and default "Oldest First" (FIFO) pipeline ordering across all dashboards:
 * Sales Rep, Accounting, Factory Head, Production Manager, Store Keeper, and Admin.
 */

export interface DateItem {
  createdAt?: string | number | Date;
  date?: string;
  time?: string;
  orderDate?: string;
  id?: string;
  orderStatus?: string;
  status?: string;
}

/**
 * Returns the current running year-month string in "YYYY-MM" format (e.g., "2026-10")
 */
export function getCurrentYearMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Extracts clean "YYYY-MM" string from any date format or ID:
 * - Enterprise ID: "OD1200051026_001" -> "2026-10"
 * - Enterprise Inquiry ID: "INQ1200051026_001" -> "2026-10"
 * - Epoch ID: "enq-1728123456789" -> "2026-10"
 * - ISO string: "2026-10-05T05:28:00.000Z" -> "2026-10"
 * - Indian/UK format: "05/10/2026" or "5/10/2026" -> "2026-10"
 * - Hyphenated format: "05-10-2026" -> "2026-10"
 * - Standard date string: "2026-10-05" -> "2026-10"
 */
export function getYearMonth(item?: DateItem | null): string {
  if (!item) return '';

  const idStr = String(item.id || '').trim();

  // 1. Enterprise ID pattern: OD{HHmm}{DD}{MM}{YY}_... or INQ/EN{HHmm}{DD}{MM}{YY}_...
  const entIdMatch = idStr.match(/^(?:OD|INQ|EN)\d{4}(\d{2})(\d{2})(\d{2})/i);
  if (entIdMatch) {
    const mm = entIdMatch[2];
    const yy = `20${entIdMatch[3]}`;
    return `${yy}-${mm.padStart(2, '0')}`;
  }

  // 2. Prefer createdAt (canonical timestamp from server or client)
  if (item.createdAt) {
    const isoStr = String(item.createdAt).trim();
    const isoMatch = isoStr.match(/^(\d{4})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}`;
    }
    const d = new Date(item.createdAt);
    if (!isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    const num = Number(item.createdAt);
    if (!isNaN(num) && num > 1500000000000) {
      const dNum = new Date(num);
      return `${dNum.getFullYear()}-${String(dNum.getMonth() + 1).padStart(2, '0')}`;
    }
  }

  // 3. Check date or orderDate property
  const rawDate = String(item.orderDate || item.date || '').trim();
  if (rawDate) {
    // Check if format starts with YYYY-MM or YYYY/MM
    const ymdMatch = rawDate.match(/^(\d{4})[-/](\d{1,2})/);
    if (ymdMatch) {
      return `${ymdMatch[1]}-${ymdMatch[2].padStart(2, '0')}`;
    }

    // Check if format is DD/MM/YYYY or MM/DD/YYYY (e.g. "05/10/2026")
    const dmyMatch = rawDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      const p1 = Number(dmyMatch[1]);
      const p2 = Number(dmyMatch[2]);
      const year = dmyMatch[3];
      const curYm = getCurrentYearMonth();
      const [curYear, curMonthStr] = curYm.split('-');
      const curMonth = Number(curMonthStr);

      let month = p2;
      // If p2 > 12 and p1 <= 12, format is MM/DD/YYYY => p1 is month
      if (p2 > 12 && p1 <= 12) {
        month = p1;
      } else if (p1 <= 12 && p2 <= 12) {
        // Both <= 12. If one matches current month in current year, resolve to that month
        if (year === curYear && p1 === curMonth) {
          month = p1;
        } else if (year === curYear && p2 === curMonth) {
          month = p2;
        }
      }
      return `${year}-${String(month).padStart(2, '0')}`;
    }

    // Fallback to standard Date parsing
    try {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
    } catch (e) {}
  }

  // 4. Timestamp embedded in ID (e.g. enq-1728123456789 or custom-ord-1728123456789-123)
  const idTimestampMatch = idStr.match(/(?:enq|ord|custom-ord|item)-(\d{10,13})/);
  if (idTimestampMatch) {
    let t = Number(idTimestampMatch[1]);
    if (t < 16000000000) t = t * 1000;
    const d = new Date(t);
    if (!isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
  }

  return '';
}

/**
 * Checks whether an item belongs to the selected month filter.
 * - If selectedMonth is 'ALL', matches everything.
 * - When current running month is selected (e.g. "2026-10"), guaranteed to keep all fresh,
 *   incoming inquiries and orders visible regardless of date format nuances.
 */
export function isItemInSelectedMonth(item: DateItem | null | undefined, selectedMonth: string): boolean {
  if (!selectedMonth || selectedMonth === 'ALL') return true;
  if (!item) return false;

  // Active pipeline orders should ALWAYS be visible so they are never lost
  const isFinished = 
    (item as any).factoryStage === 'completed' || 
    item.orderStatus === 'completed' || 
    item.orderStatus === 'dispatched' || 
    (item as any).billingStatus === 'BILLING_COMPLETED' ||
    item.status === 'completed' ||
    item.status === 'dispatched';

  if ((item as any).factoryStage && (item as any).factoryStage !== 'completed' && !isFinished) {
    return true;
  }

  const currentRunningMonth = getCurrentYearMonth();
  const isTargetingCurrentMonth = selectedMonth === currentRunningMonth;

  const itemYm = getYearMonth(item);

  // Exact match with selected month
  if (itemYm && itemYm === selectedMonth) {
    return true;
  }

  // When viewing the current running month, ensure fresh inquiries and orders are NEVER hidden
  if (isTargetingCurrentMonth) {
    // 1. If item has no detectable date at all, keep it visible in current running month
    if (!itemYm) return true;

    // 2. Check if item was created in recent 35 days
    const timestamp = getItemTimestamp(item);
    if (timestamp > 0) {
      const now = Date.now();
      const diffMs = now - timestamp;
      // Created within last 35 days or future by <= 1 day
      if (diffMs >= -86400000 && diffMs <= 35 * 86400000) {
        const itemD = new Date(timestamp);
        const ym = `${itemD.getFullYear()}-${String(itemD.getMonth() + 1).padStart(2, '0')}`;
        if (ym === currentRunningMonth) {
          return true;
        }
      }
    }

    // 3. Check enterprise order / inquiry ID
    const id = String(item.id || '');
    const entMatch = id.match(/^(?:OD|INQ|EN)\d{4}(\d{2})(\d{2})(\d{2})/i);
    if (entMatch) {
      const mm = entMatch[2];
      const yy = `20${entMatch[3]}`;
      if (`${yy}-${mm}` === currentRunningMonth) return true;
    }

    // 4. Check if date format DD/MM/YYYY vs MM/DD/YYYY has the current running month in either position
    const rawDate = String(item.orderDate || item.date || '').trim();
    const slashMatch = rawDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (slashMatch) {
      const part1 = String(slashMatch[1]).padStart(2, '0');
      const part2 = String(slashMatch[2]).padStart(2, '0');
      const year = slashMatch[3];
      const [curYear, curMonth] = currentRunningMonth.split('-');
      if (year === curYear && (part1 === curMonth || part2 === curMonth)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Extracts a numeric epoch timestamp (in milliseconds) for accurate chronological sorting.
 */
export function getItemTimestamp(item?: DateItem | null): number {
  if (!item) return 0;

  // 1. Prefer createdAt
  if (item.createdAt) {
    const t = new Date(item.createdAt).getTime();
    if (!isNaN(t)) return t;
    const num = Number(item.createdAt);
    if (!isNaN(num) && num > 1500000000000) return num;
  }

  // 2. Parse date & time string
  const dateStr = String(item.orderDate || item.date || '').trim();
  if (dateStr) {
    const dmyMatch = dateStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      let day = Number(dmyMatch[1]);
      let month = Number(dmyMatch[2]) - 1;
      const year = Number(dmyMatch[3]);
      if (month > 11 && day <= 12) {
        const temp = day;
        day = Number(dmyMatch[2]);
        month = temp - 1;
      }
      const timeStr = String(item.time || '').trim();

      if (timeStr) {
        // Try parsing e.g. "10:30 AM" or "14:30"
        const timeMatch = timeStr.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
        if (timeMatch) {
          let hours = Number(timeMatch[1]);
          const minutes = Number(timeMatch[2]);
          const mer = timeMatch[3]?.toUpperCase();
          if (mer === 'PM' && hours < 12) hours += 12;
          if (mer === 'AM' && hours === 12) hours = 0;
          return new Date(year, month, day, hours, minutes).getTime();
        }
      }
      return new Date(year, month, day).getTime();
    }

    const t = new Date(dateStr).getTime();
    if (!isNaN(t)) return t;
  }

  // 3. Fallback: extract millisecond timestamp from id if present (e.g. enq-1728123456789)
  const idMatch = String(item.id || '').match(/(?:enq|ord|custom-ord|item)-(\d{10,13})/);
  if (idMatch) {
    let val = Number(idMatch[1]);
    if (val < 16000000000) val = val * 1000;
    if (val > 1500000000000) return val;
  }

  // 4. Enterprise ID: OD{HHmm}{DD}{MM}{YY}_...
  const entIdMatch = String(item.id || '').match(/^(?:OD|INQ|EN)(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/i);
  if (entIdMatch) {
    const hh = Number(entIdMatch[1]);
    const min = Number(entIdMatch[2]);
    const dd = Number(entIdMatch[3]);
    const mm = Number(entIdMatch[4]) - 1;
    const yy = 2000 + Number(entIdMatch[5]);
    const d = new Date(yy, mm, dd, hh, min);
    if (!isNaN(d.getTime())) return d.getTime();
  }

  return 0;
}

/**
 * Formats any inquiry ID into the compact enterprise EN series format (same length/structure as OD series):
 * e.g., "custom-ord-1792734651463-678" -> "EN1320181126_678"
 * e.g., "INQ1320181126_001" -> "EN1320181126_001"
 */
export function formatShortInquiryId(item?: DateItem | string | null): string {
  if (!item) return 'EN0000000000_001';
  const rawObj: DateItem = typeof item === 'string' ? { id: item } : item;
  const rawId = String(rawObj.id || '').trim().replace(/^#/, '');
  if (!rawId) return 'EN0000000000_001';

  if (/^EN\d{10}_\d+/i.test(rawId)) {
    return rawId.toUpperCase();
  }
  if (/^INQ(\d{10}_\d+)/i.test(rawId)) {
    return rawId.replace(/^INQ/i, 'EN').toUpperCase();
  }
  if (/^ENQ[-_]?/i.test(rawId)) {
    const stripped = rawId.replace(/^ENQ[-_]?/i, '');
    if (/^(?:EN|INQ)\d{10}_\d+/i.test(stripped)) {
      return stripped.replace(/^INQ/i, 'EN').toUpperCase();
    }
  }

  const epochMatch = rawId.match(/(?:custom-ord|enq|ord|item)-(\d{10,13})(?:-(\d+))?/i);
  const ts = epochMatch ? Number(epochMatch[1]) : getItemTimestamp(rawObj);
  const seqRaw = epochMatch?.[2] || rawId.match(/(\d{1,4})$/)?.[1] || '001';
  const seq = String(Number(seqRaw) || 1).padStart(3, '0');

  if (ts > 0) {
    const d = new Date(ts < 16000000000 ? ts * 1000 : ts);
    if (!isNaN(d.getTime())) {
      const formatter = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        year: '2-digit',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
      const parts = formatter.formatToParts(d);
      const partMap: Record<string, string> = {};
      parts.forEach(p => { partMap[p.type] = p.value; });
      const hh = (partMap.hour || '12').padStart(2, '0');
      const min = (partMap.minute || '00').padStart(2, '0');
      const dd = (partMap.day || '01').padStart(2, '0');
      const mm = (partMap.month || '01').padStart(2, '0');
      const yy = (partMap.year || '26').padStart(2, '0');
      return `EN${hh}${min}${dd}${mm}${yy}_${seq}`;
    }
  }

  return `EN${rawId.replace(/[^A-Za-z0-9_]/g, '').slice(-12).toUpperCase()}`;
}

/**
 * Default pipeline comparator: OLDEST FIRST (FIFO).
 * Orders/Inquiries created earlier appear at the top so staff handles oldest pending items first.
 */
export function sortByOldestFirst<T extends DateItem>(a: T, b: T): number {
  const timeA = getItemTimestamp(a);
  const timeB = getItemTimestamp(b);
  if (timeA !== timeB) {
    return timeA - timeB; // Ascending: smallest (oldest) timestamp first
  }
  // Deterministic fallback by id
  return String(a.id || '').localeCompare(String(b.id || ''));
}

/**
 * Universal pipeline comparator: NEWEST FIRST.
 * Latest created orders/inquiries appear at the top by default.
 */
export function sortByNewestFirst<T extends DateItem>(a: T, b: T): number {
  const timeA = getItemTimestamp(a);
  const timeB = getItemTimestamp(b);
  if (timeA !== timeB) {
    return timeB - timeA; // Descending: newest timestamp first
  }
  // Deterministic fallback by id
  return String(b.id || '').localeCompare(String(a.id || ''));
}


/**
 * Generates dynamic month dropdown options starting from the current running month.
 */
export function generateMonthOptions(count = 7): Array<{ value: string; label: string }> {
  const currentDate = new Date();
  const options: Array<{ value: string; label: string }> = [];

  for (let i = 0; i < Math.min(7, Math.max(1, count)); i++) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthName = d.toLocaleString('default', { month: 'short', year: 'numeric' });
    options.push({
      value,
      label: monthName
    });
  }

  return options;
}

/**
 * React hook that manages month filter state:
 * - Automatically defaults to current running month (e.g. "2026-10")
 * - If month changes in real-time or day rolls over to new month, automatically updates to new current month
 * - Preserves manual selection if the user explicitly chose 'ALL' or a specific historical month
 */
export function usePipelineMonthFilter() {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentYearMonth());
  const [isManualSelection, setIsManualSelection] = useState<boolean>(false);

  useEffect(() => {
    const syncCurrentMonth = () => {
      const running = getCurrentYearMonth();
      // If user hasn't explicitly chosen 'ALL' or a historical month, auto-update to running month
      if (!isManualSelection) {
        setSelectedMonth(prev => {
          if (prev === 'ALL') return prev;
          if (prev !== running) return running;
          return prev;
        });
      }
    };

    // Check every 30 seconds and whenever tab/window gains focus
    const interval = setInterval(syncCurrentMonth, 30000);
    window.addEventListener('focus', syncCurrentMonth);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncCurrentMonth);
    };
  }, [isManualSelection]);

  const handleSelectMonth = (val: string) => {
    const running = getCurrentYearMonth();
    if (val === running) {
      setIsManualSelection(false); // Reset to auto-tracking current month
    } else {
      setIsManualSelection(true); // User chose 'ALL' or past month
    }
    setSelectedMonth(val);
  };

  return {
    selectedMonth,
    setSelectedMonth: handleSelectMonth,
    monthOptions: generateMonthOptions(7),
    currentRunningMonth: getCurrentYearMonth()
  };
}
