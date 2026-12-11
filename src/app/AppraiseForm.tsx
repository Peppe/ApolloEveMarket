"use client";

import {
  Fragment,
  useActionState,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  appraiseAction,
  marketRegionsAction,
  type AppraiseState,
  type AppraiseView,
} from "./actions";
import { HistoryPanel } from "./HistoryPanel";
import { OrderBookPanel } from "./OrderBookPanel";
import type { MarketPanelMode } from "./MarketPanelHost";
import { filterMarketRegions, regionForEnter } from "./region-picker";
import {
  MAX_INVENTORY_ITEMS,
  DEFAULT_CUSTOM_REGION,
  parseInventory,
  type HubKey,
  type MarketRegion,
} from "@/market-core";
import { priceRank } from "./price-rank";
import {
  decodeSharedAppraisal,
  encodeSharedAppraisal,
  MAX_SHARED_TEXT_LENGTH,
} from "./share-link";
import {
  APPRAISAL_TABS_VERSION,
  createAppraisalTab,
  migrateLegacyAppraisal,
  parseSavedAppraisals,
  resolveSharedAppraisal,
  updateAppraisalTab,
  type AppraisalTab,
} from "./appraisal-tabs";

const initialState: AppraiseState = { status: "idle", mode: "region" };
const SAMPLE_TEXT = "Tritanium 1000000\nHobgoblin I 10\nIshtar 1";
const APPRAISAL_TABS_KEY = "apolloeve-appraisal-tabs";
const LEGACY_LAST_APPRAISAL_KEY = "apolloeve-last-appraisal";
const CUSTOM_REGION_KEY = "apolloeve-custom-region";

type Mode = "region" | "station" | "system";

function isMode(value: unknown): value is Mode {
  return value === "region" || value === "station" || value === "system";
}

interface HistorySelection {
  readonly typeId: number;
  readonly itemName: string;
  readonly hubKey: HubKey | "custom";
  readonly customRegionId?: number;
}

function isk(value: number | null): string {
  if (value === null) return "-";
  if (value < 1000) return value.toFixed(2);
  return Math.round(value).toLocaleString("en-US");
}

function priceRankClass(
  value: number | null,
  prices: readonly (number | null)[],
): string {
  const rank = priceRank(value, prices);
  return rank === null ? "muted" : `price-rank-${rank}`;
}

function scopeNote(view: AppraiseView): string {
  const customRegion = `${view.customRegion.name} region`;
  if (view.mode === "region") {
    return `Every order in each hub's region, and the ${customRegion}.`;
  }
  if (view.mode === "station") {
    const jita = view.hubs[0]?.scope ?? "";
    return `Fixed hub columns use their primary stations, for example ${jita}; the custom column uses the ${customRegion}.`;
  }
  return `Fixed hub columns use each solar system, including structures; the custom column uses the ${customRegion}.`;
}

function Results({
  view,
  regions,
  onSelectRegion,
  onResetRegion,
  openHistory,
  panelMode,
  onPanelModeChange,
  onSelectHistory,
}: {
  readonly view: AppraiseView;
  readonly regions: readonly MarketRegion[];
  readonly onSelectRegion: (region: MarketRegion) => void;
  readonly onResetRegion: () => void;
  readonly openHistory: HistorySelection | null;
  readonly panelMode: MarketPanelMode;
  readonly onPanelModeChange: (mode: MarketPanelMode) => void;
  readonly onSelectHistory: (selection: HistorySelection) => void;
}) {
  const [regionChooserOpen, setRegionChooserOpen] = useState(false);
  const [regionSearch, setRegionSearch] = useState("");
  const [activeRegionIndex, setActiveRegionIndex] = useState(-1);
  const regionPickerRef = useRef<HTMLDivElement>(null);
  const regionSearchRef = useRef<HTMLInputElement>(null);
  const regionTriggerRef = useRef<HTMLButtonElement>(null);
  const visibleRegions = filterMarketRegions(regions, regionSearch);
  const activeRegionId = visibleRegions[activeRegionIndex]?.id;

  useEffect(() => {
    if (!regionChooserOpen) return;
    regionSearchRef.current?.focus();

    function closeOutside(event: PointerEvent | FocusEvent) {
      if (
        event.target instanceof Node &&
        !regionPickerRef.current?.contains(event.target) &&
        !regionTriggerRef.current?.contains(event.target)
      ) {
        setRegionChooserOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [regionChooserOpen]);

  useEffect(() => {
    if (!regionChooserOpen || activeRegionId === undefined) return;
    document
      .getElementById(`custom-region-option-${activeRegionId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeRegionId, regionChooserOpen]);

  function chooseRegion(region: MarketRegion) {
    onSelectRegion(region);
    setRegionSearch("");
    setRegionChooserOpen(false);
  }

  function handleRegionSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setRegionChooserOpen(false);
      regionTriggerRef.current?.focus();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (visibleRegions.length === 0) return;
      setActiveRegionIndex((index) => {
        if (index < 0) {
          return event.key === "ArrowDown" ? 0 : visibleRegions.length - 1;
        }
        return event.key === "ArrowDown"
          ? (index + 1) % visibleRegions.length
          : (index - 1 + visibleRegions.length) % visibleRegions.length;
      });
      return;
    }
    if (event.key === "Enter") {
      const region = regionForEnter(visibleRegions, activeRegionIndex);
      if (region !== undefined) {
        event.preventDefault();
        chooseRegion(region);
      }
    }
  }
  if (view.rows.length === 0) {
    return (
      <div className="results">
        <p className="warning">Nothing could be priced from that input.</p>
        {view.rejected.length > 0 && <Rejected view={view} />}
        {view.unresolved.length > 0 && <Unresolved view={view} />}
      </div>
    );
  }

  const sellerTotals = view.totals.map((total) => total.sell);
  const buyerTotals = view.totals.map((total) => total.buy);

  return (
    <div className="results">
      <p className="scope-note">{scopeNote(view)}</p>

      {regionChooserOpen && (
        <div
          id="custom-region-picker"
          className="region-picker"
          ref={regionPickerRef}
        >
          <label className="region-picker-label" htmlFor="region-search">
            Search regions
          </label>
          <div className="region-search-row">
            <input
              id="region-search"
              ref={regionSearchRef}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls="custom-region-options"
              aria-activedescendant={
                activeRegionIndex < 0 ||
                visibleRegions[activeRegionIndex] === undefined
                  ? undefined
                  : `custom-region-option-${visibleRegions[activeRegionIndex].id}`
              }
              type="text"
              value={regionSearch}
              onChange={(event) => {
                setRegionSearch(event.target.value);
                setActiveRegionIndex(-1);
              }}
              onKeyDown={handleRegionSearchKeyDown}
              placeholder="Type a region name"
            />
            <button
              type="button"
              className="region-clear-search"
              aria-label="Clear region search"
              disabled={regionSearch === ""}
              onClick={() => {
                setRegionSearch("");
                setActiveRegionIndex(-1);
                regionSearchRef.current?.focus();
              }}
            >
              Clear
            </button>
          </div>
          <div
            id="custom-region-options"
            className="region-options"
            role="listbox"
            aria-label="Market regions"
          >
            {visibleRegions.map((region, index) => (
              <div
                id={`custom-region-option-${region.id}`}
                key={region.id}
                className={`region-option${index === activeRegionIndex ? " active" : ""}`}
                role="option"
                aria-selected={region.id === view.customRegion.id}
                onMouseEnter={() => setActiveRegionIndex(index)}
                onClick={() => chooseRegion(region)}
              >
                {region.name}
                {region.id === view.customRegion.id && (
                  <span className="region-current">Current</span>
                )}
              </div>
            ))}
            {visibleRegions.length === 0 && (
              <p className="region-empty" role="status">
                No regions match that search.
              </p>
            )}
          </div>
          <button
            type="button"
            className="region-reset"
            aria-label="Reset custom market region to Heimatar (Rens)"
            onClick={() => {
              onResetRegion();
              setRegionSearch("");
              setRegionChooserOpen(false);
            }}
          >
            Reset to Heimatar (Rens)
          </button>
        </div>
      )}

      <div className="table-wrap">
        <table className="prices">
          <thead>
            <tr>
              <th rowSpan={2} scope="col">
                item
              </th>
              <th rowSpan={2} scope="col" className="num">
                qty
              </th>
              <th rowSpan={2} scope="col">
                side
              </th>
              {view.hubs.map((hub) => (
                <th key={hub.key} scope="col" title={hub.scope}>
                  {hub.key === "custom" ? (
                    <button
                      ref={regionTriggerRef}
                      type="button"
                      className="region-column-trigger"
                      aria-expanded={regionChooserOpen}
                      aria-haspopup="listbox"
                      aria-label={`Choose custom market region, currently ${hub.label}`}
                      aria-controls={
                        regionChooserOpen ? "custom-region-options" : undefined
                      }
                      onClick={() => {
                        setRegionSearch("");
                        setActiveRegionIndex(-1);
                        setRegionChooserOpen((open) => !open);
                      }}
                    >
                      {hub.label}{" "}
                      <span className="region-scope-label">region</span>
                      <span aria-hidden="true">v</span>
                    </button>
                  ) : (
                    hub.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.entries.map((entry, entryIndex) => {
              if (entry.type === "header") {
                return (
                  <tr
                    className={`category-heading category-heading-level-${entry.level}`}
                    key={`header-${entryIndex}`}
                  >
                    <th colSpan={3 + view.hubs.length} scope="row">
                      {entry.title}
                    </th>
                  </tr>
                );
              }
              const row = view.rows[entry.rowIndex];
              if (row === undefined) return null;
              const sellerPrices = row.cells.map((cell) => cell.sell);
              const buyerPrices = row.cells.map((cell) => cell.buy);
              return (
                <Fragment key={`item-${entry.rowIndex}`}>
                  <tr className="seller-row">
                    <th rowSpan={2} scope="row">
                      <span className="item-identity">
                        <img
                          className="item-icon"
                          src={`https://images.evetech.net/types/${row.typeId}/icon?size=64`}
                          alt=""
                          aria-hidden="true"
                          width={32}
                          height={32}
                          loading="lazy"
                        />
                        {row.name}
                      </span>
                    </th>
                    <td rowSpan={2} className="num">
                      {row.quantity.toLocaleString("en-US")}
                    </td>
                    <th scope="row" className="side-label">Sellers</th>
                    {row.cells.map((cell, index) => {
                      const hub = view.hubs[index];
                      return hub === undefined ? null : (
                        <PriceCell
                          key={hub.key}
                          item={row}
                          hubKey={hub.key}
                          customRegionId={
                            hub.key === "custom" ? view.customRegion.id : undefined
                          }
                          hubLabel={hub.label}
                          side="sell"
                          value={cell.sell}
                          prices={sellerPrices}
                          openHistory={openHistory}
                          onSelectHistory={onSelectHistory}
                        />
                      );
                    })}
                  </tr>
                  <tr className="buyer-row">
                    <th scope="row" className="side-label">Buyers</th>
                    {row.cells.map((cell, index) => {
                      const hub = view.hubs[index];
                      return hub === undefined ? null : (
                        <PriceCell
                          key={hub.key}
                          item={row}
                          hubKey={hub.key}
                          customRegionId={
                            hub.key === "custom" ? view.customRegion.id : undefined
                          }
                          hubLabel={hub.label}
                          side="buy"
                          value={cell.buy}
                          prices={buyerPrices}
                          openHistory={openHistory}
                          onSelectHistory={onSelectHistory}
                        />
                      );
                    })}
                  </tr>
                  {openHistory?.typeId === row.typeId && (
                    <tr className="history-table-row">
                      <td colSpan={3 + view.hubs.length}>
                        {panelMode === "history" ? (
                          <HistoryPanel
                            key={`${row.typeId}-${openHistory.hubKey}-${openHistory.customRegionId ?? ""}`}
                            panelId={`market-panel-${row.typeId}-${openHistory.hubKey}-${openHistory.customRegionId ?? ""}`}
                            typeId={row.typeId}
                            itemName={row.name}
                            hubKey={openHistory.hubKey}
                            customRegionId={openHistory.customRegionId}
                            panelMode={panelMode}
                            onPanelModeChange={onPanelModeChange}
                          />
                        ) : (
                          <OrderBookPanel
                            key={`${row.typeId}-${openHistory.hubKey}-${openHistory.customRegionId ?? ""}`}
                            panelId={`market-panel-${row.typeId}-${openHistory.hubKey}-${openHistory.customRegionId ?? ""}`}
                            typeId={row.typeId}
                            itemName={row.name}
                            hubKey={openHistory.hubKey}
                            mode={view.mode}
                            customRegionId={openHistory.customRegionId}
                            panelMode={panelMode}
                            onPanelModeChange={onPanelModeChange}
                          />
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="seller-row">
              <th rowSpan={2} scope="row">total</th>
              <td rowSpan={2} />
              <th scope="row" className="side-label">Sellers</th>
              {view.totals.map((total, index) => (
                <td
                  key={view.hubs[index]?.key ?? index}
                  className={`num strong hub-start ${priceRankClass(total.sell, sellerTotals)}`}
                >
                  {isk(total.sell)}
                </td>
              ))}
            </tr>
            <tr className="buyer-row">
              <th scope="row" className="side-label">Buyers</th>
              {view.totals.map((total, index) => (
                <td
                  key={view.hubs[index]?.key ?? index}
                  className={`num strong hub-start ${priceRankClass(total.buy, buyerTotals)}`}
                >
                  {isk(total.buy)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="legend">
        <strong>Buyers</strong> = best buy order, what you receive by selling
        into it. <strong>Sellers</strong> = best sell order, what you pay by
        buying from them. Red is more expensive and green is cheaper across
        hubs for that row. A dash means no orders on that side in that scope.
      </p>

      {view.unresolved.length > 0 && <Unresolved view={view} />}
      {view.rejected.length > 0 && <Rejected view={view} />}
    </div>
  );
}

function PriceCell({
  item,
  hubKey,
  customRegionId,
  hubLabel,
  side,
  value,
  prices,
  openHistory,
  onSelectHistory,
}: {
  readonly item: AppraiseView["rows"][number];
  readonly hubKey: HubKey | "custom";
  readonly customRegionId?: number;
  readonly hubLabel: string;
  readonly side: "buy" | "sell";
  readonly value: number | null;
  readonly prices: readonly (number | null)[];
  readonly openHistory: HistorySelection | null;
  readonly onSelectHistory: (selection: HistorySelection) => void;
}) {
  const expanded =
    openHistory?.typeId === item.typeId &&
    openHistory.hubKey === hubKey &&
    (hubKey !== "custom" ||
      openHistory.customRegionId === customRegionId);
  const panelId = `market-panel-${item.typeId}-${hubKey}-${customRegionId ?? ""}`;
  const sideName = side === "sell" ? "Sellers" : "Buyers";

  return (
    <td
      className={`num hub-start ${priceRankClass(value, prices)}${expanded ? " history-active" : ""}`}
    >
      <button
        type="button"
        className="price-cell-trigger"
        aria-label={`${expanded ? "Close" : "Open"} ${item.name} market panel for ${hubLabel}, ${sideName}`}
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onClick={() =>
          onSelectHistory({
            typeId: item.typeId,
            itemName: item.name,
            hubKey,
            customRegionId,
          })
        }
      >
        {isk(value)}
      </button>
    </td>
  );
}

function Unresolved({ view }: { view: AppraiseView }) {
  return (
    <p className="warning">
      Not found as an inventory type:{" "}
      {view.unresolved.map((entry) => `${entry.name} x${entry.quantity}`).join(", ")}
    </p>
  );
}

function Rejected({ view }: { view: AppraiseView }) {
  return (
    <ul className="warning-list">
      {view.rejected.map((entry) => (
        <li key={`${entry.line}-${entry.raw}`}>
          line {entry.line}: {entry.reason} ({entry.raw})
        </li>
      ))}
    </ul>
  );
}

export function AppraiseForm() {
  const [tabs, setTabs] = useState<readonly AppraisalTab[]>([
    createAppraisalTab("initial"),
  ]);
  const [activeTabId, setActiveTabId] = useState("initial");
  const [hydrated, setHydrated] = useState(false);
  const [regionsHydrated, setRegionsHydrated] = useState(false);
  const [regions, setRegions] = useState<readonly MarketRegion[]>([]);
  const [customRegion, setCustomRegion] =
    useState<MarketRegion>(DEFAULT_CUSTOM_REGION);
  const [regionError, setRegionError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [openHistory, setOpenHistory] = useState<HistorySelection | null>(null);
  const [panelMode, setPanelMode] = useState<MarketPanelMode>("history");
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [resultTabId, setResultTabId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitAfterActivation = useRef(false);
  const submitAfterRestore = useRef(false);
  const invalidShareLink = useRef(false);
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  const text = activeTab?.text ?? "";
  const mode: Mode = activeTab?.mode ?? "region";

  function updateTab(
    tabId: string,
    changes: Partial<Pick<AppraisalTab, "name" | "text" | "mode">>,
  ) {
    setTabs((current) => updateAppraisalTab(current, tabId, changes));
  }

  useEffect(() => {
    let active = true;
    void marketRegionsAction()
      .then((result) => {
        if (!active) return;
        if (result.status === "error") {
          setRegionError(result.message);
          setRegions([DEFAULT_CUSTOM_REGION]);
          return;
        }

        setRegions(result.regions);
        let selected = DEFAULT_CUSTOM_REGION;
        try {
          const savedRegionId = Number(
            window.localStorage.getItem(CUSTOM_REGION_KEY),
          );
          selected =
            result.regions.find((region) => region.id === savedRegionId) ??
            DEFAULT_CUSTOM_REGION;
        } catch {
          setStorageWarning(
            "Browser storage is unavailable; app preferences cannot be remembered.",
          );
        }
        setCustomRegion(selected);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setRegionError(
          error instanceof Error
            ? `Region list failed: ${error.message}`
            : "Region list failed for an unknown reason.",
        );
        setRegions([DEFAULT_CUSTOM_REGION]);
      })
      .finally(() => {
        if (active) setRegionsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function restoreAppraisals() {
      let restoredTabs: readonly AppraisalTab[] = [
        createAppraisalTab(crypto.randomUUID()),
      ];
      let restoredActiveId = restoredTabs[0]?.id ?? "initial";
      let shouldAppraise = false;

      try {
        const savedTabs = window.localStorage.getItem(APPRAISAL_TABS_KEY);
        if (savedTabs !== null) {
          const parsed = parseSavedAppraisals(savedTabs);
          if (parsed === null) {
            setStorageWarning(
              "Saved appraisals could not be restored; start with a new appraisal.",
            );
          } else {
            restoredTabs = parsed.tabs;
            restoredActiveId = parsed.activeTabId;
            const selectedTab = restoredTabs.find(
              (tab) => tab.id === restoredActiveId,
            );
            shouldAppraise =
              selectedTab !== undefined && selectedTab.text.trim() !== "";
          }
        } else {
          const savedText = window.localStorage.getItem(
            LEGACY_LAST_APPRAISAL_KEY,
          );
          if (savedText?.trim()) {
            const legacyTab = migrateLegacyAppraisal(
              restoredActiveId,
              savedText,
            );
            restoredTabs = [legacyTab];
            restoredActiveId = legacyTab.id;
            shouldAppraise = true;
          }
        }
      } catch {
        setStorageWarning(
          "Browser storage is unavailable; app preferences cannot be remembered.",
        );
      }

      const fragment = window.location.hash;
      if (fragment !== "") {
        try {
          const shared = await decodeSharedAppraisal(fragment);
          if (!active) return;
          invalidShareLink.current = false;
          const resolution = resolveSharedAppraisal(
            restoredTabs,
            shared.text,
            shared.mode,
            () => crypto.randomUUID(),
          );
          restoredTabs = resolution.tabs;
          restoredActiveId = resolution.activeTabId;
          shouldAppraise = true;
        } catch (error: unknown) {
          if (!active) return;
          shouldAppraise = false;
          invalidShareLink.current = true;
          setShareError(
            error instanceof Error
              ? `Invalid share link: ${error.message}`
              : "Invalid share link. Check the URL and try again.",
          );
        }
      }

      if (!active) return;
      setTabs(restoredTabs);
      setActiveTabId(restoredActiveId);
      submitAfterRestore.current = shouldAppraise;
      setHydrated(true);
    }

    void restoreAppraisals();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !regionsHydrated || !submitAfterRestore.current) return;
    submitAfterRestore.current = false;
    if (text.trim() !== "") formRef.current?.requestSubmit();
  }, [hydrated, regionsHydrated, text, mode]);

  useEffect(() => {
    if (!hydrated || tabs.length === 0 || activeTab === undefined) return;
    try {
      window.localStorage.setItem(
        APPRAISAL_TABS_KEY,
        JSON.stringify({
          version: APPRAISAL_TABS_VERSION,
          tabs,
          activeTabId,
        }),
      );
    } catch {
      setStorageWarning(
        "Browser storage is unavailable; app preferences cannot be remembered.",
      );
    }
  }, [activeTab, activeTabId, hydrated, tabs]);

  useEffect(() => {
    if (!regionsHydrated || !submitAfterActivation.current) return;
    submitAfterActivation.current = false;
    if (text.trim() !== "") formRef.current?.requestSubmit();
  }, [activeTabId, customRegion, regionsHydrated, tabs, text]);

  // Capture the active tab and scope in the submitted data so the action saves
  // the input against the tab that actually owned the form submission.
  const [state, formAction, pending] = useActionState(
    async (previous: AppraiseState, formData: FormData) => {
      const submittedTabId = formData.get("appraisalTabId");
      const rawMode = formData.get("mode");
      const submittedMode = isMode(rawMode) ? rawMode : null;
      if (
        typeof submittedTabId !== "string" ||
        submittedTabId === "" ||
        submittedMode === null
      ) {
        return {
          ...previous,
          status: "error" as const,
          mode,
          message: "Could not identify the active appraisal. Please try again.",
        };
      }
      const submittedText = String(formData.get("text") ?? "");
      if (
        invalidShareLink.current &&
        submittedText.trim() === ""
      ) {
        setResultTabId(submittedTabId);
        return {
          ...previous,
          status: "error" as const,
          message: "Enter an inventory before appraising this invalid link.",
          mode: submittedMode,
        };
      }
      const appraisalText =
        submittedText.trim() === "" ? SAMPLE_TEXT : submittedText;
      setResultTabId(submittedTabId);
      updateTab(submittedTabId, { text: appraisalText });
      formData.set("text", appraisalText);
      formData.set("mode", submittedMode);
      const result = await appraiseAction(previous, formData);
      const parsedItemCount = parseInventory(appraisalText).items.length;
      if (
        appraisalText.length > MAX_SHARED_TEXT_LENGTH ||
        parsedItemCount > MAX_INVENTORY_ITEMS
      ) {
        updateShareFragment("");
        setShareError(
          "Appraisal ran, but this inventory exceeds the share-link limits.",
        );
        return result;
      }

      try {
        const fragment = await encodeSharedAppraisal(
          appraisalText,
          submittedMode,
        );
        updateShareFragment(fragment);
        invalidShareLink.current = false;
        setShareError(null);
      } catch (error) {
        updateShareFragment("");
        setShareError(
          error instanceof Error
            ? `Appraisal ran, but a share link could not be created: ${error.message}`
            : "Appraisal ran, but a share link could not be created.",
        );
      }
      return result;
    },
    initialState,
  );

  useEffect(() => {
    if (state.view !== undefined) setOpenHistory(null);
  }, [state.view]);

  function chooseMode(next: Mode) {
    if (pending || activeTab === undefined || next === mode) return;
    updateTab(activeTab.id, { mode: next });
    setResultTabId(null);
    setOpenHistory(null);
    if (text.trim() !== "") submitAfterActivation.current = true;
  }

  function chooseRegion(region: MarketRegion) {
    if (pending || region.id === customRegion.id) return;
    setCustomRegion(region);
    setOpenHistory(null);
    try {
      window.localStorage.setItem(CUSTOM_REGION_KEY, String(region.id));
    } catch {
      setStorageWarning(
        "Browser storage is unavailable; app preferences cannot be remembered.",
      );
    }
    if (text.trim() !== "") submitAfterActivation.current = true;
  }

  function resetRegion() {
    chooseRegion(DEFAULT_CUSTOM_REGION);
  }

  function activateTab(tabId: string) {
    if (pending || tabId === activeTabId) return;
    setActiveTabId(tabId);
    setResultTabId(null);
    setOpenHistory(null);
    submitAfterActivation.current = true;
  }

  function beginRename(tab: AppraisalTab) {
    if (pending) return;
    if (tab.id !== activeTabId) activateTab(tab.id);
    setEditingTabId(tab.id);
    setEditingName(tab.name);
  }

  function saveName(tabId: string, name: string) {
    updateTab(tabId, { name });
    setEditingTabId(null);
  }

  function addTab() {
    if (pending) return;
    const tab = createAppraisalTab(crypto.randomUUID());
    setTabs((current) => [...current, tab]);
    setActiveTabId(tab.id);
    setResultTabId(null);
    setOpenHistory(null);
    setEditingTabId(null);
  }

  function closeTab(tabId: string) {
    if (pending || tabs.length <= 1) return;
    const index = tabs.findIndex((tab) => tab.id === tabId);
    if (index < 0) return;
    const remaining = tabs.filter((tab) => tab.id !== tabId);
    setTabs(remaining);
    setEditingTabId((current) => (current === tabId ? null : current));
    if (tabId !== activeTabId) return;

    const nextActive = tabs[index + 1] ?? tabs[index - 1];
    if (nextActive === undefined) return;
    setActiveTabId(nextActive.id);
    setResultTabId(null);
    setOpenHistory(null);
    submitAfterActivation.current = true;
  }

  function updateShareFragment(fragment: string) {
    if (window.location.hash === fragment) return;
    const nextUrl = `${window.location.pathname}${window.location.search}${fragment}`;
    window.history.replaceState(window.history.state, "", nextUrl);
  }

  return (
    <section className="appraise">
      <div className="appraisal-tabs" role="group" aria-label="Appraisals">
        {tabs.map((tab) => (
          <div
            className={`appraisal-tab${tab.id === activeTabId ? " active" : ""}`}
            key={tab.id}
            onClick={() => activateTab(tab.id)}
          >
            {editingTabId === tab.id ? (
              <input
                autoFocus
                className="appraisal-tab-editor"
                aria-label={`Rename appraisal ${tab.name || "Appraisal"}`}
                value={editingName}
                disabled={pending}
                onChange={(event) => setEditingName(event.target.value)}
                onBlur={(event) => saveName(tab.id, event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    saveName(tab.id, event.currentTarget.value);
                  }
                }}
              />
            ) : (
              <button
                type="button"
                className="appraisal-tab-name"
                aria-pressed={tab.id === activeTabId}
                aria-label={`Rename and select appraisal ${tab.name || "Appraisal"}`}
                disabled={pending}
                onClick={(event) => {
                  event.stopPropagation();
                  beginRename(tab);
                }}
                onKeyDown={(event) => {
                  if (event.key === "F2") {
                    event.preventDefault();
                    beginRename(tab);
                  }
                }}
              >
                {tab.name || "Appraisal"}
              </button>
            )}
            {tabs.length > 1 && (
              <button
                type="button"
                className="appraisal-tab-close"
                aria-label={`Close ${tab.name || "Appraisal"}`}
                disabled={pending}
                onClick={(event) => {
                  event.stopPropagation();
                  closeTab(tab.id);
                }}
              >
                x
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="appraisal-tab-add"
          aria-label="Add appraisal"
          disabled={pending}
          onClick={addTab}
        >
          +
        </button>
      </div>

      <form ref={formRef} action={formAction}>
        <input
          type="hidden"
          name="appraisalTabId"
          value={activeTab?.id ?? ""}
        />
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name="customRegionId" value={customRegion.id} />
        {storageWarning !== null && (
          <p className="warning">
            {storageWarning}
          </p>
        )}
        <label className="field-label" htmlFor="text">
          Inventory or item names
        </label>
        <textarea
          id="text"
          name="text"
          rows={8}
          spellCheck={false}
          value={text}
          onChange={(event) => {
            if (activeTab !== undefined) {
              updateTab(activeTab.id, { text: event.target.value });
            }
          }}
          onKeyDown={(event) => {
            if (
              event.key !== "Enter" ||
              (!event.metaKey && !event.ctrlKey) ||
              !regionsHydrated
            ) {
              return;
            }
            event.preventDefault();
            if (!pending) formRef.current?.requestSubmit();
          }}
          placeholder={SAMPLE_TEXT}
        />

        <div className="controls">
          <div className="scope" role="group" aria-label="Price scope">
            <span className="scope-label">Price scope</span>
            <button
              type="button"
              className={mode === "region" ? "seg on" : "seg"}
              aria-pressed={mode === "region"}
              disabled={pending}
              onClick={() => chooseMode("region")}
            >
              Region
            </button>
            <button
              type="button"
              className={mode === "system" ? "seg on" : "seg"}
              aria-pressed={mode === "system"}
              disabled={pending}
              onClick={() => chooseMode("system")}
            >
              System
            </button>
            <button
              type="button"
              className={mode === "station" ? "seg on" : "seg"}
              aria-pressed={mode === "station"}
              disabled={pending}
              onClick={() => chooseMode("station")}
            >
              Station
            </button>
          </div>

          <button
            type="submit"
            className="appraise-button"
            disabled={pending || !regionsHydrated}
          >
            {pending ? "Pricing..." : "Appraise"}
          </button>
        </div>
      </form>

      {regionError !== null && <p className="error" role="alert">{regionError}</p>}
      {!pending &&
        resultTabId === activeTab?.id &&
        state.status === "error" && (
        <p className="error">{state.message}</p>
      )}
      {shareError !== null && (
        <p className="error" role="alert">{shareError}</p>
      )}
      {!pending &&
        resultTabId === activeTab?.id &&
        state.view !== undefined && (
        <Results
          view={state.view}
          regions={regions}
          onSelectRegion={chooseRegion}
          onResetRegion={resetRegion}
          openHistory={openHistory}
          panelMode={panelMode}
          onPanelModeChange={setPanelMode}
          onSelectHistory={(selection) => {
            const isSame =
              openHistory?.typeId === selection.typeId &&
              openHistory.hubKey === selection.hubKey &&
              openHistory.customRegionId === selection.customRegionId;
            if (isSame) {
              setOpenHistory(null);
              return;
            }
            setOpenHistory(selection);
            setPanelMode("history");
          }}
        />
        )}
    </section>
  );
}
