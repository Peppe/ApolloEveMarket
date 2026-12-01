import { describe, expect, it } from "vitest";
import type { EsiMarketHistory } from "../market-core";
import { readFixtureJson } from "../market-core/testing/fixtures";
import {
  availableHistoryRange,
  defaultHistoryRange,
  getHistoryBounds,
  presetHistoryRange,
  resolveHistoryRange,
  utcDateToday,
} from "./history-range";

const history = readFixtureJson<EsiMarketHistory[]>("history-forge-tritanium");
const today = "2026-11-25";
const fallback = { startDate: "2025-11-26", endDate: "2026-11-25" };

describe("history range helpers", () => {
  it("finds the available observation bounds", () => {
    expect(getHistoryBounds(history)).toEqual({
      earliest: "2025-10-01",
      latest: "2026-11-18",
    });
    expect(getHistoryBounds([])).toBeNull();
  });

  it("uses the current UTC date", () => {
    expect(utcDateToday(new Date("2026-11-25T23:59:59Z"))).toBe("2026-11-25");
    expect(utcDateToday(new Date("2026-11-26T00:00:00Z"))).toBe("2026-11-26");
  });

  it("defaults to one year ending today", () => {
    expect(defaultHistoryRange(history, today)).toEqual(fallback);
    expect(defaultHistoryRange([], today)).toBeNull();
  });

  it("keeps the default window length even before the earliest observation", () => {
    expect(defaultHistoryRange(history, "2025-10-03")).toEqual({
      startDate: "2024-10-04",
      endDate: "2025-10-03",
    });
  });

  it("builds today-anchored presets", () => {
    expect(presetHistoryRange(history, "1-week", today)).toEqual({
      startDate: "2026-11-19",
      endDate: "2026-11-25",
    });
    expect(presetHistoryRange(history, "1-month", today)).toEqual({
      startDate: "2026-10-27",
      endDate: "2026-11-25",
    });
    expect(presetHistoryRange(history, "3-months", today)).toEqual({
      startDate: "2026-08-28",
      endDate: "2026-11-25",
    });
    expect(presetHistoryRange(history, "1-year", today)).toEqual(fallback);
    expect(presetHistoryRange(history, "all", today)).toEqual({
      startDate: "2025-10-01",
      endDate: "2026-11-25",
    });
  });

  it("keeps a preset window length even before the earliest observation", () => {
    expect(presetHistoryRange(history, "1-week", "2025-10-03")).toEqual({
      startDate: "2025-09-27",
      endDate: "2025-10-03",
    });
  });

  it("keeps a preset window length for a short-history item", () => {
    const shortHistory = history.filter((row) => row.date >= "2026-11-01");
    const selection = {
      preset: "1-year" as const,
      startDate: "",
      endDate: "",
    };

    expect(resolveHistoryRange(shortHistory, selection, today)).toEqual(fallback);
    expect(resolveHistoryRange(history, selection, today)).toEqual(fallback);
    expect(selection).toEqual({
      preset: "1-year",
      startDate: "",
      endDate: "",
    });
  });

  it("keeps a custom range for a short-history item without changing the selection", () => {
    const shortHistory = history.filter((row) => row.date >= "2026-11-01");
    const selection = {
      preset: "" as const,
      startDate: "2025-11-01",
      endDate: "2026-06-01",
    };

    expect(resolveHistoryRange(shortHistory, selection, today)).toEqual({
      startDate: "2025-11-01",
      endDate: "2026-06-01",
    });
    expect(resolveHistoryRange(history, selection, today)).toEqual({
      startDate: "2025-11-01",
      endDate: "2026-06-01",
    });
    expect(selection).toEqual({
      preset: "",
      startDate: "2025-11-01",
      endDate: "2026-06-01",
    });
  });

  it("allows a selected end date through today beyond the newest row", () => {
    expect(
      availableHistoryRange(
        history,
        { startDate: "2026-11-18", endDate: "2026-11-25" },
        today,
      ),
    ).toEqual({ startDate: "2026-11-18", endDate: "2026-11-25" });
  });

  it("clamps a selected end date to today", () => {
    expect(
      availableHistoryRange(
        history,
        { startDate: "2026-11-18", endDate: "2026-11-26" },
        today,
      ),
    ).toEqual({ startDate: "2026-11-18", endDate: "2026-11-25" });
  });

  it("preserves a deliberate past end date", () => {
    expect(
      availableHistoryRange(
        history,
        { startDate: "2025-11-01", endDate: "2026-06-01" },
        today,
      ),
    ).toEqual({ startDate: "2025-11-01", endDate: "2026-06-01" });
  });

  it("keeps a selected start date before the earliest observation", () => {
    expect(
      availableHistoryRange(
        history,
        { startDate: "2025-09-01", endDate: "2026-11-25" },
        today,
      ),
    ).toEqual({ startDate: "2025-09-01", endDate: "2026-11-25" });
  });

  it("allows an empty window without inventing observations", () => {
    expect(
      availableHistoryRange(
        history,
        { startDate: "2026-11-25", endDate: "2026-11-25" },
        today,
      ),
    ).toEqual({ startDate: "2026-11-25", endDate: "2026-11-25" });
  });

  it("uses the today-anchored default when no range is saved", () => {
    expect(
      availableHistoryRange(history, { startDate: "", endDate: "" }, today),
    ).toEqual(fallback);
  });

  it("keeps a saved range that predates the available observations", () => {
    expect(
      availableHistoryRange(
        history,
        { startDate: "2025-01-01", endDate: "2025-09-30" },
        today,
      ),
    ).toEqual({ startDate: "2025-01-01", endDate: "2025-09-30" });
  });

  it("falls back to the default for unusable saved ranges", () => {
    expect(
      availableHistoryRange(
        history,
        { startDate: "2026-11-26", endDate: "2026-11-27" },
        today,
      ),
    ).toEqual(fallback);
    expect(
      availableHistoryRange(
        history,
        { startDate: "2026-11-25", endDate: "2025-10-01" },
        today,
      ),
    ).toEqual(fallback);
  });

  it("returns null when there is no history", () => {
    expect(
      availableHistoryRange([], { startDate: "", endDate: "" }, today),
    ).toBeNull();
    expect(presetHistoryRange([], "1-week", today)).toBeNull();
  });
});
