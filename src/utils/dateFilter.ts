/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DatePreset = 'today' | 'yesterday' | 'last_7_days' | 'this_month' | 'all_time' | 'custom';

export interface DateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  preset: DatePreset;
  label: string;
}

/**
 * Format a Date object to YYYY-MM-DD string in local time
 */
export function getLocalDateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Generate start and end date for a given preset
 */
export function getPresetDateRange(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): DateRange {
  const now = new Date();
  const todayStr = getLocalDateString(now);

  switch (preset) {
    case 'today':
      return {
        startDate: todayStr,
        endDate: todayStr,
        preset: 'today',
        label: 'Today'
      };

    case 'yesterday': {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = getLocalDateString(y);
      return {
        startDate: yStr,
        endDate: yStr,
        preset: 'yesterday',
        label: 'Yesterday'
      };
    }

    case 'last_7_days': {
      const d7 = new Date();
      d7.setDate(d7.getDate() - 6);
      return {
        startDate: getLocalDateString(d7),
        endDate: todayStr,
        preset: 'last_7_days',
        label: 'Last 7 Days'
      };
    }

    case 'this_month': {
      const dMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      return {
        startDate: getLocalDateString(dMonth),
        endDate: todayStr,
        preset: 'this_month',
        label: 'This Month'
      };
    }

    case 'all_time':
      return {
        startDate: '2020-01-01',
        endDate: '2099-12-31',
        preset: 'all_time',
        label: 'All Time'
      };

    case 'custom': {
      const start = customStart || todayStr;
      const end = customEnd || todayStr;
      return {
        startDate: start,
        endDate: end,
        preset: 'custom',
        label: `${formatDateShort(start)} - ${formatDateShort(end)}`
      };
    }
  }
}

/**
 * Check if a date string falls inside [startDate, endDate] (inclusive, YYYY-MM-DD)
 */
export function isDateWithinRange(
  dateStr: string | undefined | null,
  startDate: string,
  endDate: string
): boolean {
  if (!dateStr) return false;
  // dateStr can be ISO string like '2026-11-03T08:30:00.000Z' or '2026-11-03'
  const itemDate = dateStr.slice(0, 10);
  return itemDate >= startDate && itemDate <= endDate;
}

/**
 * Format YYYY-MM-DD to human friendly short date (e.g. "03 Nov")
 */
export function formatDateShort(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const parts = dateStr.slice(0, 10).split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short' });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

/**
 * Format full date for bill item (e.g. "03 Nov 2026, 04:30 PM")
 */
export function formatFullDateTime(dateStr: string | undefined | null): string {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-PK', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return dateStr;
  }
}
