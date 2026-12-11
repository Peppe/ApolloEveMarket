import { describe, expect, it } from "vitest";
import {
  createAppraisalTab,
  findMatchingAppraisal,
  migrateLegacyAppraisal,
  parseSavedAppraisals,
  resolveSharedAppraisal,
  updateAppraisalTab,
} from "./appraisal-tabs";

describe("appraisal tabs", () => {
  it("creates a default empty Region appraisal", () => {
    expect(createAppraisalTab("tab-1")).toEqual({
      id: "tab-1",
      name: "Appraisal",
      text: "",
      mode: "region",
    });
  });

  it("migrates the legacy inventory text without changing it", () => {
    expect(migrateLegacyAppraisal("legacy", "Tritanium 10\n")).toEqual({
      id: "legacy",
      name: "Appraisal",
      text: "Tritanium 10\n",
      mode: "region",
    });
  });

  it("saves submitted text to the tab identified by its submitted id", () => {
    const tabs = [
      { id: "first", name: "First", text: "Old input", mode: "region" as const },
      { id: "second", name: "Second", text: "Other input", mode: "station" as const },
    ];

    expect(
      updateAppraisalTab(tabs, "first", { text: "New input" }),
    ).toEqual([
      { ...tabs[0], text: "New input" },
      tabs[1],
    ]);
  });

  it("restores a valid saved tab list and selected tab", () => {
    expect(
      parseSavedAppraisals(
        JSON.stringify({
          version: 1,
          tabs: [
            { id: "one", name: "Minerals", text: "Tritanium", mode: "region" },
            { id: "two", name: "Ships", text: "Ishtar", mode: "station" },
          ],
          activeTabId: "two",
        }),
      ),
    ).toEqual({
      version: 1,
      tabs: [
        { id: "one", name: "Minerals", text: "Tritanium", mode: "region" },
        { id: "two", name: "Ships", text: "Ishtar", mode: "station" },
      ],
      activeTabId: "two",
    });
  });

  it.each([
    "not-json",
    JSON.stringify({ version: 2, tabs: [], activeTabId: "one" }),
    JSON.stringify({ version: 1, tabs: [], activeTabId: "one" }),
    JSON.stringify({
      version: 1,
      tabs: [{ id: "one", name: "A", text: "", mode: "invalid" }],
      activeTabId: "one",
    }),
    JSON.stringify({
      version: 1,
      tabs: [
        { id: "one", name: "A", text: "", mode: "region" },
        { id: "one", name: "B", text: "", mode: "system" },
      ],
      activeTabId: "one",
    }),
    JSON.stringify({
      version: 1,
      tabs: [{ id: "one", name: "A", text: "", mode: "region" }],
      activeTabId: "missing",
    }),
  ])("rejects malformed or unsupported saved state: %s", (value) => {
    expect(parseSavedAppraisals(value)).toBeNull();
  });

  it("matches exact inventory text and price scope in tab order", () => {
    const tabs = [
      { id: "first", name: "First", text: "Tritanium ", mode: "region" as const },
      { id: "second", name: "Second", text: "Tritanium", mode: "station" as const },
      { id: "third", name: "Third", text: "Tritanium", mode: "station" as const },
    ];

    expect(findMatchingAppraisal(tabs, "Tritanium", "station")?.id).toBe(
      "second",
    );
    expect(findMatchingAppraisal(tabs, "Tritanium", "region")).toBeUndefined();
  });

  it("selects an existing share configuration without changing its name", () => {
    const tabs = [
      { id: "first", name: "Minerals", text: "Tritanium", mode: "region" as const },
      { id: "second", name: "Second", text: "Tritanium", mode: "region" as const },
    ];

    expect(
      resolveSharedAppraisal(tabs, "Tritanium", "region", () => "unused"),
    ).toEqual({ tabs, activeTabId: "first" });
  });

  it("appends an Appraisal tab for a share configuration not already saved", () => {
    const tabs = [
      { id: "first", name: "Minerals", text: "Tritanium", mode: "region" as const },
    ];

    expect(
      resolveSharedAppraisal(tabs, "Ishtar 1", "station", () => "shared"),
    ).toEqual({
      tabs: [
        tabs[0],
        {
          id: "shared",
          name: "Appraisal",
          text: "Ishtar 1",
          mode: "station",
        },
      ],
      activeTabId: "shared",
    });
  });
});
