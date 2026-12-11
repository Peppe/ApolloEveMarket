# Phase 14 - Multilevel inventory headings

Status: draft

Goal: let users organize pasted inventories with five Markdown-style heading
levels, from `#` through `#####`, and show that hierarchy in the appraisal
table.

## Scope

In: parsing heading levels, preserving heading hierarchy alongside item order,
rendering distinct levels in the results table, and tests for parsing and
display data.

Out: collapsible sections, separate totals per heading, heading metadata in
share URLs, headings deeper than level 5, and changes to item pricing or
duplicate quantity semantics.

## Input format

- A heading line has one to five consecutive `#` characters, followed by a
  space and a non-empty title. Leading whitespace is allowed, as for existing
  headings; title whitespace is trimmed.
- The number of `#` characters sets the heading level: `#` is level 1, `##`
  is level 2, through `#####` as level 5.
- A recognized heading with no title is rejected with a readable reason.
- A heading with more than five `#` characters followed by a space is rejected
  with a readable reason that the supported range is levels 1 through 5.
- A heading at level N replaces any active heading at level N or deeper.
  Headings at shallower levels remain active ancestors. Items belong to the
  active heading path.
- Items and headings retain their input order. Duplicate items continue to
  merge case-insensitively and sum quantities; the merged item stays at its
  first input position and in that position's heading path.
- Existing inputs without headings keep their current parsing and display
  behavior.

## Results presentation

- Each visible heading is rendered as one table row between item rows, spanning
  the full table width.
- The heading row's visual treatment communicates its level, including
  appropriate indentation or equivalent hierarchy cues while retaining the
  existing theme and readable contrast.
- A heading is shown only if at least one resolved, priced item belongs to it
  or to one of its descendant headings. Empty headings and branches containing
  no priced items are omitted.
- A heading row does not alter price cells, history/order-book panel behavior,
  totals, or the final totals rows.
- Heading-only input continues to use the existing "Nothing could be priced"
  message.

## Acceptance criteria

- [ ] `# Gallente` parses as a level 1 heading and `## Frigates` as a level 2
      heading, through `#####` as level 5; none are parsed as items.
- [ ] Heading level and title survive parsing and appraisal without losing
      hierarchy or input order.
- [ ] A child heading retains its shallower active headings as ancestors; a
      same-level heading replaces its previous sibling for following items.
- [ ] Empty titles and headings deeper than level 5 are rejected clearly.
- [ ] Results render the five heading levels distinctly and span all table
      columns.
- [ ] Headings with no resolved, priced descendants are omitted, while
      headings with priced descendants remain in the correct order.
- [ ] Existing heading-free input, duplicate merging, input limits, pricing
      totals, and panel interactions remain correct.
- [ ] The feature is covered by parser and results tests.
- [ ] `npm run typecheck`, `npm test`, and `npm run build` pass.
