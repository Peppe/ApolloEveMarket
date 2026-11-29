import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  RANGE_VERSION,
  parseSettings,
} from "./chart-settings";

describe("parseSettings", () => {
  it("returns defaults for missing or malformed storage", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("null")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps a current range and its candle unit", () => {
    expect(
      parseSettings(
        JSON.stringify({
          unit: "week",
          startDate: "2026-01-01",
          endDate: "2026-02-01",
          panelMode: "history",
          rangeVersion: RANGE_VERSION,
        }),
      ),
    ).toEqual({
      unit: "week",
      startDate: "2026-01-01",
      endDate: "2026-02-01",
      panelMode: "history",
      rangeVersion: RANGE_VERSION,
    });
  });

  it("migrates a pre-version range to the today-anchored default", () => {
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
      panelMode: "history",
      rangeVersion: RANGE_VERSION,
    });
  });

  it("discards invalid dates and unknown candle units", () => {
    expect(
      parseSettings(
        JSON.stringify({
          unit: "2-weeks",
          startDate: "2026-02-30",
          endDate: "yesterday",
          rangeVersion: RANGE_VERSION,
        }),
      ),
    ).toEqual({
      unit: "day",
      startDate: "",
      endDate: "",
      panelMode: "history",
      rangeVersion: RANGE_VERSION,
    });
  });
});
