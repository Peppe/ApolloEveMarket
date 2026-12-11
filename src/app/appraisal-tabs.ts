import type { PriceMode } from "@/market-core";

export const APPRAISAL_TABS_VERSION = 1;

export interface AppraisalTab {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly mode: PriceMode;
}

export interface SavedAppraisals {
  readonly version: typeof APPRAISAL_TABS_VERSION;
  readonly tabs: readonly AppraisalTab[];
  readonly activeTabId: string;
}

export function createAppraisalTab(id: string): AppraisalTab {
  return { id, name: "Appraisal", text: "", mode: "region" };
}

export function migrateLegacyAppraisal(
  id: string,
  text: string,
): AppraisalTab {
  return { ...createAppraisalTab(id), text };
}

export function updateAppraisalTab(
  tabs: readonly AppraisalTab[],
  tabId: string,
  changes: Partial<Pick<AppraisalTab, "name" | "text" | "mode">>,
): readonly AppraisalTab[] {
  return tabs.map((tab) => (tab.id === tabId ? { ...tab, ...changes } : tab));
}

function isPriceMode(value: unknown): value is PriceMode {
  return value === "region" || value === "system" || value === "station";
}

export function parseSavedAppraisals(value: string): SavedAppraisals | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("version" in parsed) ||
    parsed.version !== APPRAISAL_TABS_VERSION ||
    !("tabs" in parsed) ||
    !Array.isArray(parsed.tabs) ||
    parsed.tabs.length === 0 ||
    !("activeTabId" in parsed) ||
    typeof parsed.activeTabId !== "string"
  ) {
    return null;
  }

  const tabs: AppraisalTab[] = [];
  const ids = new Set<string>();
  for (const candidate of parsed.tabs) {
    if (
      typeof candidate !== "object" ||
      candidate === null ||
      !("id" in candidate) ||
      typeof candidate.id !== "string" ||
      candidate.id === "" ||
      ids.has(candidate.id) ||
      !("name" in candidate) ||
      typeof candidate.name !== "string" ||
      !("text" in candidate) ||
      typeof candidate.text !== "string" ||
      !("mode" in candidate) ||
      !isPriceMode(candidate.mode)
    ) {
      return null;
    }

    ids.add(candidate.id);
    tabs.push({
      id: candidate.id,
      name: candidate.name,
      text: candidate.text,
      mode: candidate.mode,
    });
  }

  if (!ids.has(parsed.activeTabId)) return null;

  return {
    version: APPRAISAL_TABS_VERSION,
    tabs,
    activeTabId: parsed.activeTabId,
  };
}

export function findMatchingAppraisal(
  tabs: readonly AppraisalTab[],
  text: string,
  mode: PriceMode,
): AppraisalTab | undefined {
  return tabs.find((tab) => tab.text === text && tab.mode === mode);
}

export function resolveSharedAppraisal(
  tabs: readonly AppraisalTab[],
  text: string,
  mode: PriceMode,
  createId: () => string,
): { readonly tabs: readonly AppraisalTab[]; readonly activeTabId: string } {
  const matchingTab = findMatchingAppraisal(tabs, text, mode);
  if (matchingTab !== undefined) {
    return { tabs, activeTabId: matchingTab.id };
  }

  const newTab = {
    ...createAppraisalTab(createId()),
    text,
    mode,
  };
  return {
    tabs: [...tabs, newTab],
    activeTabId: newTab.id,
  };
}
