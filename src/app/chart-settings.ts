import type { HistoryUnit } from "../market-core";
import {
  isHistoryRangePreset,
  type HistoryRangePreset,
} from "./history-range";

export const SETTINGS_KEY = "apolloeve-chart-settings";
export const RANGE_VERSION = 3;

export interface ChartSettings {
  readonly unit: HistoryUnit;
  readonly startDate: string;
  readonly endDate: string;
  readonly preset: HistoryRangePreset | "";
  readonly panelMode: "history";
  readonly rangeVersion: number;
}

export const DEFAULT_SETTINGS: ChartSettings = {
  unit: "day",
  startDate: "",
  endDate: "",
  preset: "1-year",
  panelMode: "history",
  rangeVersion: RANGE_VERSION,
};

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return (
    Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value
  );
}

export function isHistoryUnit(value: unknown): value is HistoryUnit {
  return (
    value === "day" ||
    value === "3-days" ||
    value === "week" ||
    value === "month"
  );
}

export function parseSettings(value: string | null): ChartSettings {
  if (value === null) return DEFAULT_SETTINGS;
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_SETTINGS;
    const data = parsed as Record<string, unknown>;
    const unit = isHistoryUnit(data.unit) ? data.unit : DEFAULT_SETTINGS.unit;
    if (data.rangeVersion !== RANGE_VERSION) {
      return { ...DEFAULT_SETTINGS, unit };
    }

    const startDate = isDate(data.startDate) ? data.startDate : "";
    const endDate = isDate(data.endDate) ? data.endDate : "";
    if (isHistoryRangePreset(data.preset)) {
      return {
        ...DEFAULT_SETTINGS,
        unit,
        preset: data.preset,
        startDate,
        endDate,
      };
    }
    if (startDate !== "" && endDate !== "" && startDate <= endDate) {
      return {
        ...DEFAULT_SETTINGS,
        unit,
        preset: "",
        startDate,
        endDate,
      };
    }
    return { ...DEFAULT_SETTINGS, unit };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
