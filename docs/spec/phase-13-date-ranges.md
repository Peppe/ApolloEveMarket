# Phase 13 - History range controls

Status: done (2026-11-29, updated 2026-12-01)

Goal: give the market history panel explicit, predictable range controls so a
user can jump to a common window, choose exact start and end dates, and include
the current day even when ESI's newest daily observation is older.

This phase extends the "Date range and zoom" behavior of Phase 8. The rest of
the panel - candle unit, market scope, charts, loading and caching - is
unchanged.

## Starting point

- Phase 8 added the inline history panel, a Range menu (1 month, 3 months,
  6 months, 1 year, all), From and To date inputs, and saved chart settings.
- The panel currently ends presets at the latest ESI observation and caps the
  end date there, so a user cannot see today while ESI history lags behind the
  current date.
- The pending `feat/history-end-date-today` branch moves range calculation into
  `src/app/history-range.ts` and allows an end date through the current UTC
  date. This phase absorbs that work and completes the control set.

## Scope

In: a fixed set of range presets, custom From and To date inputs, an end date
selectable through the current UTC date, shared range resolution moved to a
UI-free module, chained start/end inputs, saved-range fallback, and tests.

Out: new candle units or chart types, range state in share URLs, pricing an
inventory from historical data, server-side or per-item range persistence,
time-zone or non-UTC local dates, and ESI fetch or cache changes.

## Range model

- All dates are ISO `YYYY-MM-DD` calendar dates interpreted in UTC.
- `today` is the current UTC date, supplied by the same helper the panel uses.
- Available bounds are the earliest and latest daily observations returned by
  ESI for the selected item and market scope.
- The default range is one year ending at today (UTC). It keeps that full
  length even when the item has less than a year of observations.
- Every preset and the default range ends at today (UTC), so the current day is
  always the right edge even when ESI has no observation for it yet.
- A saved range is usable when both dates are present, valid, and ordered after
  the end is capped at today (`startDate <= endDate`).
- A usable custom range is kept as entered; it is not clamped to the earliest
  observation, and it may sit entirely before or after the available
  observations. Only the end moves down to `today`.
- If the saved range is missing, malformed, starts after today, or is inverted,
  the default range is used instead.
- Derived or clamped ranges are never written back to local storage. Only an
  explicit preset choice or date edit changes the saved settings, so viewing an
  item with short history cannot shrink the shared range.
- A valid range may contain no observations; the panel then shows its existing
  "No history observations in this date range." message. Missing dates are
  never filled with zero, copied forward, or otherwise fabricated.
- Empty history keeps the existing "No market history is available for this
  item." state and does not render range controls.

## Presets

- The Range menu offers five choices: `1 week`, `1 month`, `3 months`,
  `1 year`, and `All available`.
- A preset ends at today (UTC), not at the latest available observation, so
  the selected window always includes the current day. If ESI has no
  observation for today yet, the day remains visible but empty.
- A fixed preset of N days selects N calendar days ending today regardless of
  the item's available history; days without observations stay empty.
- `All available` selects the item's earliest observation through today.
- Choosing a preset stores the preset and its dates in the saved settings
  immediately, and the menu keeps showing that preset.
- The menu shows `Custom dates` when no preset is active, for example after the
  user edits a From or To date manually.

## Custom dates

- The From input accepts any valid date through today (UTC).
- The To input accepts any valid date through today (UTC).
- Both inputs render the resolved range, not the raw saved values, so the
  active preset or a defaulted range is visible.
- Editing either date switches the menu to `Custom dates` and starts from the
  range currently shown, not from stale saved values.
- Moving From past To moves To forward to the same date.
- Moving To before From moves From back to the same date.
- Clearing an input or entering an incomplete date is ignored; the previous
  valid range stays in place.
- The native date picker is keyboard operable and keeps the existing labels and
  focus styling.
- Changing either date rerenders the price-range chart, the volume chart, and
  the plotted-data table from the same start and end boundary.

## Settings persistence

- Settings continue to use the `apolloeve-chart-settings` local-storage key.
- Stored fields are candle unit, start date, end date, active preset, and panel
  mode, plus a version marker used only to migrate the old range behavior.
- The active preset is stored so the menu shows it after reload; a preset is
  recomputed from today and the current item's history when it is resolved.
- Settings written before this phase may end at the old data edge, the latest
  observation. On first load after this phase, treat those settings as having
  no saved range and apply the today-anchored default instead of carrying the
  old end date forward.
- Settings written after this phase keep deliberate custom dates, including a
  deliberately chosen past end date. Do not guess the migration from the dates
  alone; use the version marker.
- Range settings are shared by every item, hub, and market scope; they are not
  stored per item.
- A preset or date edit saves immediately and applies to the next opened panel.
- Opening a panel or selecting an item is not persisted.
- Missing keys, malformed JSON, unknown candle units, and non-date strings fall
  back to defaults without blocking the table.
- When local storage is unavailable, the panel keeps working in memory and
  continues to show the existing storage notice.

## Range resolution module

- Range calculation lives in `src/app/history-range.ts` and imports nothing
  from React or Next.js, so it can be tested directly.
- It exports bounds lookup, UTC today, preset windows, and a pure resolver that
  takes the history rows, the saved selection (dates plus active preset), and
  today's date and returns the resolved range or `null` for empty history.
- The panel uses the resolver for the initial range and for every settings
  change; no second copy of the clamping rules remains in the component.
- The pending `feat/history-end-date-today` branch is the starting point for
  the module and its tests.

## Acceptance criteria

- [x] The Range menu offers exactly 1 week, 1 month, 3 months, 1 year, and All
      available, and each selects the documented window.
- [x] The menu shows the active preset after selection and after reload, and
      shows `1 year` on first load.
- [x] Every preset and the default range ends at the current UTC date, even
      when the newest ESI observation is older.
- [x] Today is inside every preset window even when ESI has no observation for
      it; no bar is fabricated for a missing day.
- [x] Viewing an item with short history keeps the full preset window and does
      not shrink the saved shared range; returning to a long-history item shows
      the full range again.
- [x] Custom From and To inputs select any ordered range ending no later than
      today.
- [x] The To date can be set through the current UTC date even when the latest
      ESI observation is earlier.
- [x] A To date after today is clamped by the resolver and cannot be entered
      through the date input.
- [x] Moving From past To moves To forward; moving To before From moves From
      back.
- [x] The price chart, volume chart, and plotted-data table all use the same
      resolved window.
- [x] Missing days stay missing; an empty window shows the no-observations
      message instead of fabricated bars.
- [x] Settings persist in `apolloeve-chart-settings` across panels, items, hubs,
      and reloads; malformed or unavailable settings fall back safely.
- [x] Settings saved by the previous version at the old data edge migrate once
      to the today-anchored default instead of keeping the chart ending before
      today.
- [x] A custom range outside the item's observations is preserved rather than
      clamped to the earliest observation.
- [x] Range resolution and the absorbed end-date-through-today cases are
      covered by fixture tests in the UI-free module.
- [x] `npm run typecheck`, `npm test`, and `npm run build` pass.

## Verification notes

Implemented 2026-11-29. Updated 2026-12-01 so presets keep their full window
for short-history items and the menu shows the active preset.

- `src/app/history-range.test.ts` covers the observation bounds, the
  today-anchored default, all five presets, full-length preset and custom
  windows for short-history items, today capping, empty windows, deliberate
  past end dates, and default fallback. It uses the committed
  `history-forge-tritanium` fixture (earliest 2025-10-01, latest 2026-11-18).
- `src/app/chart-settings.test.ts` covers the range-version migration and the
  stored active preset: settings from before this phase discard their dates but
  keep the candle unit, current preset settings keep the preset, and current
  custom settings keep valid dates.
- The panel renders the five presets, shows the stored preset, ends them at
  today, caps both date inputs at the current UTC date, switches to
  `Custom dates` on a manual edit, and uses the shared resolver for the price
  chart, volume chart, and plotted-data table.
- `npm run typecheck`, `npm test` (126 tests), and `npm run build` pass.
