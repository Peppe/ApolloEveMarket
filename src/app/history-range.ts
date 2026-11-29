import type { EsiMarketHistory } from "../market-core";

export interface HistoryDateRange {
  readonly startDate: string;
  readonly endDate: string;
}

export interface HistoryBounds {
  readonly earliest: string;
  readonly latest: string;
}

export type HistoryRangePreset =
  | "1-week"
  | "1-month"
  | "3-months"
  | "1-year"
  | "all";

const DAY_MS = 24 * 60 * 60 * 1000;

const PRESET_DAYS: Record<Exclude<HistoryRangePreset, "all">, number> = {
  "1-week": 7,
  "1-month": 30,
  "3-months": 90,
  "1-year": 365,
};

export function isHistoryRangePreset(
  value: string,
): value is HistoryRangePreset {
  return (
    value === "1-week" ||
    value === "1-month" ||
    value === "3-months" ||
    value === "1-year" ||
    value === "all"
  );
}

export function getHistoryBounds(
  rows: readonly EsiMarketHistory[],
): HistoryBounds | null {
  if (rows.length === 0) return null;
  const dates = rows.map((row) => row.date).sort();
  const earliest = dates[0];
  const latest = dates[dates.length - 1];
  return earliest === undefined || latest === undefined
    ? null
    : { earliest, latest };
}

export function utcDateToday(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function shiftDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

export function defaultHistoryRange(
  rows: readonly EsiMarketHistory[],
  today: string,
): HistoryDateRange | null {
  const bounds = getHistoryBounds(rows);
  if (bounds === null || today < bounds.earliest) return null;
  const startDate = shiftDays(today, -364);
  return {
    startDate: startDate < bounds.earliest ? bounds.earliest : startDate,
    endDate: today,
  };
}

export function presetHistoryRange(
  rows: readonly EsiMarketHistory[],
  preset: HistoryRangePreset,
  today: string,
): HistoryDateRange | null {
  const bounds = getHistoryBounds(rows);
  if (bounds === null || today < bounds.earliest) return null;
  if (preset === "all") {
    return { startDate: bounds.earliest, endDate: today };
  }
  const startDate = shiftDays(today, -(PRESET_DAYS[preset] - 1));
  return {
    startDate: startDate < bounds.earliest ? bounds.earliest : startDate,
    endDate: today,
  };
}

export function availableHistoryRange(
  rows: readonly EsiMarketHistory[],
  settings: HistoryDateRange,
  today: string,
): HistoryDateRange | null {
  const bounds = getHistoryBounds(rows);
  const defaultRange = defaultHistoryRange(rows, today);
  if (bounds === null || defaultRange === null) return null;

  if (!settings.startDate || !settings.endDate) return defaultRange;
  if (settings.endDate < bounds.earliest || settings.startDate > today) {
    return defaultRange;
  }
  const startDate =
    settings.startDate < bounds.earliest ? bounds.earliest : settings.startDate;
  const endDate = settings.endDate > today ? today : settings.endDate;
  return startDate > endDate ? defaultRange : { startDate, endDate };
}
