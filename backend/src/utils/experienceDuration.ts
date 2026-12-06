const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
  spring: 3, summer: 6, fall: 9, autumn: 9, winter: 1,
};

function parseYearMonth(raw?: string): [number, number] | null {
  if (!raw) return null;
  const s = raw.trim().replace(/[.,]+$/, "");
  const low = s.toLowerCase();
  if (["present", "current", "now", "ongoing"].includes(low)) {
    const now = new Date();
    return [now.getUTCFullYear(), now.getUTCMonth() + 1];
  }
  const iso = s.match(/^((?:19|20)\d{2})-(\d{1,2})$/);
  if (iso) return [Number(iso[1]), Number(iso[2])];

  const slash = s.match(/^(\d{1,2})\/((?:19|20)\d{2})$/);
  if (slash) return [Number(slash[2]), Number(slash[1])];

  const word = s.match(/^([A-Za-z]+)\.?\s*,?\s*((?:19|20)\d{2})$/);
  if (word) {
    const mo = MONTH_MAP[word[1].toLowerCase()] ?? 1;
    return [Number(word[2]), mo];
  }

  const yrOnly = s.match(/\b((?:19|20)\d{2})\b/);
  if (yrOnly) return [Number(yrOnly[1]), 1];

  return null;
}

/**
 * Computes total years of experience by merging overlapping [start, end] intervals.
 * Returns 0.0 when no dated roles exist (never invents flat years per role).
 */
export function computeExperienceYears(
  experiences: Array<{ startDate?: string; endDate?: string; isCurrent?: boolean }> = []
): number {
  const intervals: Array<[number, number]> = [];
  for (const exp of experiences) {
    const start = parseYearMonth(exp.startDate);
    const end = exp.isCurrent ? parseYearMonth("Present") : parseYearMonth(exp.endDate);
    if (!start) continue;
    const sIdx = start[0] * 12 + (start[1] - 1);
    const eIdx = end ? end[0] * 12 + (end[1] - 1) : sIdx + 1;
    if (eIdx < sIdx) continue;
    intervals.push([sIdx, Math.max(sIdx + 1, eIdx)]);
  }
  if (intervals.length === 0) return 0;

  intervals.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [intervals[0]];
  for (let i = 1; i < intervals.length; i++) {
    const last = merged[merged.length - 1];
    if (intervals[i][0] <= last[1]) {
      last[1] = Math.max(last[1], intervals[i][1]);
    } else {
      merged.push(intervals[i]);
    }
  }

  const months = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
  return Math.round(Math.min(40, months / 12) * 10) / 10;
}
