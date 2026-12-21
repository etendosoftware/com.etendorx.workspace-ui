# Relative dates in the date column filter

The "Select dates" window of a date column offers the same relative dates as Classic, next to the fixed date.

## Options

Each end of the filter (the only date in one-date mode, "From" and "To" in range mode) has a list. Its first entry
is the fixed date, typed or picked in the calendar. The others, in Classic's order:

| Kind | Options |
| --- | --- |
| No quantity | Today, Yesterday, Tomorrow, Current day of last week / next week, Current day of last month / next month |
| With a quantity N (0–1000) | N days / weeks / months / quarters / years ago; N days / weeks / months / quarters / years from now |

A month or a year that is shorter than the day of the date gives the last day of that month (31 March minus 1 month is
28 or 29 February). A quarter is three months, and the current day of last week is seven days ago.

A quantity that is empty, negative, above 1000 or not a whole number is reported in the field, and the window cannot
be confirmed until it is right.

## How it is stored

The filter value keeps a **mark**, not the day: `@today`, `@yesterday`, `@tomorrow`, `@lastweek`, `@nextweek`,
`@lastmonth`, `@nextmonth`, and `@-7d` ("7 days ago") or `@+2m` ("2 months from now") with the unit `d`, `w`, `m`,
`q` or `y`. A range is `@-7d - @today`; a fixed end stays an ISO day (`2026-01-01 - @today`).

The marks are resolved to ISO days only when the criteria of the request are built
(`LegacyColumnFilterUtils.createColumnFilterCriteria`, `packages/api-client/src/utils/search-utils.ts`). This is why:

- a saved view that has a relative date follows the current day each time it is applied;
- the views and filters saved before, with fixed days, keep working without any change.

The logic (parsing, formatting and resolving the marks) is in `packages/api-client/src/utils/relative-date.ts`; the
selection model of the window is in `packages/ComponentLibrary/src/components/RangeDateModal/dateFilterSelection.ts`.

## Texts

The names of the options are texts of the catalogs of the component library (`dateModal.relative.*`, with `{count}`
for the quantity), in English and in the Spanish names Classic uses.

## Tests

- Unit: `relative-date.test.ts`, `search-utils-relative-dates.test.ts`, `dateFilterSelection.relative.test.ts`,
  `RangeDateModal.relative.test.tsx`, `DateSelector.relative.test.tsx`.
- End to end: `GRDmDateColumnFilterTest.spec.ts` (relative range, reopening the window, quantity validation).
