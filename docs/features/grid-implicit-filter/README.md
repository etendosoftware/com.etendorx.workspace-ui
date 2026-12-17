# Grid implicit filter and failed loads

Jira: ETC-98 (part of the ETC-94 pull request).

The implicit filter is the default filter of a tab: its HQL filter clause and, on the top tab of a transactional
window, "only draft and recently modified documents". It is on when the tab opens, and a message over the grid says
so ([Classic preferences](../classic-preferences/README.md)). A failed load never changes it, as in Classic.

## Behavior

| Event | Implicit filter |
|---|---|
| Funnel icon of the toolbar | Turned off or on |
| Record opened from a direct link | Turned off, so the record shows whatever its state |
| Change of the parent record while one record is pinned by its id | Turned on |
| Saved view applied | The value stored in the view |
| Failed load (server error, network failure, timeout) | Unchanged |

When a load fails:

- **Window grid.** The error takes the place of the rows, with a Retry button. Refresh and the funnel of the toolbar
  keep working: both ask the server again, and the next successful load brings the message and the rows back.
- **Process grid (Pick & Execute).** The error shows in a toast with a Retry action, which stays until it is closed,
  retried or the process is closed. The grid, its filters and the other parameters stay on screen.
- **The text**, the same for both: the message of the server; a network text when the server cannot be reached; a
  permission text when the role cannot read the data; a generic one otherwise.
- **A tab with nothing to load** (its parent has no record selected) forgets the error of the previous parent.

## Decisions

- **The datasource hook only reports the failure.** `useDatasource` used to turn the filter off and load again when a
  filtered load failed, hiding the error. It no longer receives the setter of the filter, so a load cannot change it.
- **A failed answer is not cached.** Identical grid requests are reused for 30 seconds. An answer with an error, also
  one sent with a 200, is left out: reopening the window or using the funnel reaches the server again.
- **Process grids keep the grid on screen**, with or without implicit filter, because Classic announces the failure
  over the process and leaves it usable. Configuration errors (tab or process metadata) still replace the grid.

## Differences with Classic

- Classic shows the error of a window grid in its message bar, over the grid. The new UI shows it in the place of the
  rows, as it already did for grids without implicit filter.
- Classic announces the failure of a process grid in a popup. The new UI uses a toast, as for other server errors
  ([Session and server errors](../session-error-handling/README.md)), and adds Retry.

## Filters that always fail

A tab whose filter clause is wrong cannot load while the filter is on. It shows the error, and the funnel turns the
filter off to see the records, as in Classic. The fix belongs to the module that defines the tab. The analysis of
ETC-98 found one: SII Monitor › Cash Criterion Payments (`org.openbravo.module.sii`), whose clause reads
`aeatsiiEstado`, a property its view does not have.

## Tests

- Unit: `useDatasource`, `useTableData.grouping`, `datasourceError`, `useGridLoadErrorToast`, `TableErrorDisplay` and,
  in the API client, `datasource`.
- End to end: GRDp ([Playwright E2E](../../testing/playwright-e2e/README.md)).

## Main files

| File | Role |
|---|---|
| `MainUI/hooks/useDatasource.ts` | Loads the records and reports the failure |
| `MainUI/hooks/table/useTableData.tsx` | Changes of the filter: funnel, direct link, parent record |
| `MainUI/utils/table/datasourceError.ts` | Text of the error |
| `MainUI/components/Table/TableErrorDisplay.tsx` | Error of a window grid |
| `MainUI/components/ProcessModal/hooks/useGridLoadErrorToast.ts` | Error of a process grid |
| `api-client/src/api/datasource.ts` | Cache of the answers |
