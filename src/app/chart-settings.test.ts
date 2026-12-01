import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  RANGE_VERSION,
  parseSettings,
} from "./chart-settings";

describe("parseSettings", () => {
  it("returns the one-year preset for missing or malformed storage", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("null")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps an active preset and its candle unit", () => {
    expect(
      parseSettings(
        JSON.stringify({
          unit: "week",
          startDate: "2026-01-01",
          endDate: "2026-02-01",
          preset: "1-month",
          panelMode: "history",
          rangeVersion: RANGE_VERSION,
        }),
      ),
    ).toEqual({
      unit: "week",
      startDate: "2026-01-01",
      endDate: "2026-02-01",
      preset: "1-month",
      panelMode: "history",
      rangeVersion: RANGE_VERSION,
    });
  });

  it("keeps valid custom dates when no preset is active", () => {
    expect(
      parseSettings(
        JSON.stringify({
          unit: "month",
          startDate: "2026-01-01",
          endDate: "2026-02-01",
          preset: "",
          panelMode: "history",
          rangeVersion: RANGE_VERSION,
        }),
      ),
    ).toEqual({
      unit: "month",
      startDate: "2026-01-01",
      endDate: "2026-02-01",
      preset: "",
      panelMode: "history",
      rangeVersion: RANGE_VERSION,
    });
  });

  it("migrates settings from before the preset field", () => {
    expect(
      parseSettings(
        JSON.stringify({
          unit: "month",
          startDate: "2025-01-01",
          endDate: "2025-12-31",
          panelMode: "history",
        }),
      ),
    ).toEqual({
      unit: "month",
      startDate: "",
      endDate: "",
      preset: "1-year",
      panelMode: "history",
      rangeVersion: RANGE_VERSION,
    });
  });

  it("falls back to the one-year preset for invalid values", () => {
    expect(
      parseSettings(
        JSON.stringify({
          unit: "2-weeks",
          startDate: "2026-02-30",
          endDate: "yesterday",
          preset: "",
          rangeVersion: RANGE_VERSION,
        }),
      ),
    ).toEqual(DEFAULT_SETTINGS);
  });
});
