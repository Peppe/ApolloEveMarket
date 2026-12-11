# Phase 15 - Multiple appraisals

Status: done (2026-12-11)

Goal: let users keep several named inventory appraisals in the browser and
switch between them, while only requesting current prices for the active tab.

## Scope

In: a horizontal appraisal tab bar, adding and closing tabs, renaming tabs,
per-tab inventory and price scope, browser-local persistence, lazy appraisal
when a tab becomes active, and routing share links to a matching or new tab.

Out: server-side saved appraisals, accounts or cross-device sync, saved market
prices, limits on the number of tabs, and changes to market math, input
parsing, chart settings, or share-link encoding.

## Tab model

- There is always at least one tab. A new browser profile starts with one tab
  and retains the existing first-visit sample appraisal behavior.
- Each tab has a stable local id, a name, its exact inventory text, and its
  selected price scope. Each tab's inventory and scope are independent.
- A newly added tab is named `Appraisal` and starts with empty inventory. The
  existing empty-submit behavior remains unchanged. Its price scope uses the
  app's existing default, Region.
- Tabs have no app-imposed maximum count. Storage failures are reported using
  the app's existing local-storage warning behavior; they do not silently
  discard the in-memory tabs.
- Only tab state is persisted. Prices and appraisal results are not stored as
  authoritative data; selecting a tab obtains current prices through the
  existing appraisal path.
- Existing locally stored single-appraisal input and scope are migrated into
  one tab. Migration must not lose the saved input or scope; if no scope was
  previously saved, use the existing Region default.

## Tab bar and interaction

- Place a horizontal tab bar after the page title and description.
- The bar shows one tab for each saved appraisal, followed by a `+` control
  that appends a new tab.
- Left-clicking a tab name changes it to an editable name field. Enter or
  leaving the field by blur saves the name and exits edit mode.
- Each tab has a close (`x`) control when there is more than one tab. The last
  remaining tab has no close control and cannot be removed.
- Closing an inactive tab leaves the active tab selected. Closing the active
  tab selects the tab immediately to its right, or the tab to its left when
  the closed tab was last.
- The active tab is visually and accessibly distinguishable. The plus, close,
  and rename controls remain keyboard accessible and have accessible names.

## Appraisal behavior

- Only the active tab can submit an appraisal or trigger an automatic
  appraisal. Inactive tabs do not issue price requests or continue background
  appraisal work.
- Selecting a tab activates it and appraises its current inventory and scope
  using the normal server-side appraisal flow when its inventory is non-empty.
  An empty tab remains idle until the user submits; existing empty-submit
  sample behavior remains unchanged. Existing input limits, error handling,
  pricing behavior, and loading feedback apply.
- Editing inventory alone does not appraise it. The active tab's existing
  Appraise action submits that tab's text and scope; edits to one tab do not
  alter another tab.
- Changing the active tab's price scope follows the existing behavior and
  reappraises its inventory. Changing an inactive tab's scope only saves that
  tab's setting; it does not start appraisal work until the tab is activated.
- Switching tabs does not copy inventory, scope, or results between tabs.
- The selected tab is remembered. On a normal visit without a share-link
  fragment, restore the tabs and select the last active tab, then appraise
  only that tab. On the first visit, initialize the one-tab sample behavior.

## Share-link behavior

- Keep the Phase 9 self-contained fragment format and its meaning unchanged:
  links carry exact inventory text and price scope, but no prices. Existing
  scope codes and local custom-region behavior remain unchanged.
- When a valid share link opens, compare its exact inventory text and scope
  with each saved tab's configuration.
- If a matching tab exists, select and appraise that tab without changing its
  name or creating a duplicate.
- If no matching tab exists, append a new `Appraisal` tab with the link's
  inventory and scope, select it, and appraise it.
- If multiple tabs match, select the first matching tab in tab-bar order.
- A share-link fragment takes precedence over the remembered active tab. An
  invalid fragment follows the existing Phase 9 error behavior and must not
  create a tab or replace saved tab data.
- After an active tab is appraised, its exact inventory and scope are
  represented in the current share URL as in Phase 9. Editing text without
  appraising does not change the URL.

## Persistence

- Persist tab order, stable ids, names, inventory text, price scope, and the
  last active tab in browser local storage.
- Restore saved tabs before processing a valid share link so link matching can
  focus an existing tab.
- Validate stored data before use. Missing, malformed, or unsupported stored
  data must leave the app usable and must not restore prices or submit
  untrusted state as an appraisal.
- When local storage is unavailable or writes fail, keep the current session
  usable in memory and show the existing storage warning.
- Appraisal tabs do not change the persistence behavior of chart settings or
  the local custom fifth-column region.

## Acceptance criteria

- [x] A horizontal tab bar appears after the title and description, with an
      active tab, one or more appraisal tabs, and a plus control at the end.
- [x] A new tab has the name `Appraisal`, empty inventory, and its own price
      scope; editing or appraising it does not change other tabs.
- [x] Clicking a tab name enters edit mode; Enter and blur both save the name
      and exit edit mode.
- [x] Tabs can be closed except when only one remains; closing the active tab
      follows the documented adjacent-tab selection rule.
- [x] Only the active tab can trigger appraisal work; inactive tabs issue no
      price requests while the user works in another tab.
- [x] Activating a non-empty tab appraises its own inventory and scope with
      current data; activating an empty tab does not issue a price request.
- [x] Tab order, names, inventory text, scope, and active selection persist
      across reloads, and legacy single-appraisal state migrates without loss.
- [x] Appraising edited inventory saves the submitted text to that tab; switching
      away and back retains the edited inventory.
- [x] A normal visit restores and appraises only the last active tab; a first
      visit retains the existing sample behavior.
- [x] Opening a valid share link selects the first matching tab without
      duplicating it, or appends and activates a new tab when none matches.
- [x] Opening a valid share link does not overwrite a matching tab's name;
      invalid links show the existing error and do not modify saved tabs.
- [x] Share links continue to encode only exact inventory and price scope,
      with no stored prices or server-side appraisal state.
- [x] Storage unavailability or invalid saved state leaves the app usable and
      surfaces the existing storage warning where applicable.
- [x] `npm run typecheck`, `npm test`, and `npm run build` pass.

## Verification notes

Implemented 2026-12-11. Tab persistence and validation, legacy migration,
exact share matching, append behavior, and saving submitted text to its tab
are covered by `src/app/appraisal-tabs.test.ts`. Browser checks covered add,
rename, close, restore after reload, and confirmed that activating an empty tab
issues no appraisal request.

- `npm run typecheck` passes.
- `npm test` passes (142 tests).
- `npm run build` passes.
