# Grid summaries

The summary row under a grid shows an aggregate of some columns (sum, average, minimum, maximum or count). The New
UI follows Classic: the Application Dictionary decides which columns start with a summary, the tab decides whether
summaries are allowed, and window grids let the user change them.

## Behavior

### Where the summary functions come from

- **Dictionary.** A field with `AD_Field.EM_OBUIAPP_SummaryFn` starts the grid with that summary function on its
  column. The field metadata already carries it (`obuiappSummaryfn`). Classic quotes the standard names (`'sum'`);
  both forms are read. The standard functions are `sum`, `avg`, `min`, `max` and `count` (Classic
  `OBViewGrid.SUPPORTED_SUMMARY_FUNCTIONS`).
- **User (window grids only).** The header context menu and the column actions menu set or remove the summary of a
  column, as before. Sum and average are offered only on numeric columns.

### Whether the tab allows summaries

The tab metadata carries `allowSummaryFunctions`, resolved on the server with the Classic rule
(`OBViewGridComponent.getAllowSummaryFunctions`):

1. never for a tab whose table is HQL or datasource based;
2. otherwise the tab grid configuration decides when it says yes or no (the first one by sequence number and id);
3. otherwise the system grid configuration decides;
4. otherwise summaries are allowed.

When a tab does not allow them, the grid starts without summaries and offers no summary menu. A backend that does not
send the flag is treated as allowing them (the Classic default).

### Window grids

- The grid starts with the dictionary summaries while the tab has no summaries of its own. Once the user changes
  them, even to none, the user's choice applies for the rest of the session.
- The values come from the server, over all the filtered records, as in Classic: a separate datasource request with
  `_summary` (`useTableData.fetchSummary`).
- Applying a saved view replaces every summary with the view's ones. The standard view (reset) brings the dictionary
  summaries back, as Classic rebuilds the grid from its definition.
- Saved views capture the summaries as the grid shows them, dictionary ones included (the toolbar reads the same
  defaults as the grid).

### Process grids (Pick and Edit)

- The grid shows the dictionary summaries. There is no summary menu, as in Classic (`OBPickAndExecuteGrid`).
- The values are computed in the browser on the rows the grid holds, edits and added rows included, as Classic does.
  Sums are rounded to the most decimals of the summed values, so `50 + 34.99` gives `84.99`.
- The summary is drawn in the table's own footer cells (`withSummaryFooters`, MRT `Footer` + `enableTableFooter`), so
  each total lines up with its column: process grids use the semantic table layout, where the browser sizes the
  columns, and a separate row with the columns' nominal widths would not line up. The footer is sticky when the rows
  scroll; with few rows it sits right under them.

### Presentation

The row shows the translated function label (`table.summary.*`) and the value with the format of its column's cells
(`formatNumber`); a count is shown as an integer. Without summaries the row is not rendered and the grid is unchanged.

## Decisions

- **Classic parity first.** The dictionary summaries, the `allowSummaryFunctions` rule and the standard view follow
  Classic, including hiding the summary menu where Classic does not allow summaries (HQL and datasource tables cannot
  answer `_summary` anyway).
- **The dictionary defaults are not written to the window store** until the user changes the summaries, so a reset
  or a tab without summaries keeps working as before. The setter starts from the same defaults the grid shows, so a
  first change does not drop them.
- **JavaScript summary functions of the dictionary are not supported.** The dictionary also accepts the name of a
  JavaScript function; no field uses one today, and such a column shows no summary.

## Configuration

- `AD_Field.EM_OBUIAPP_SummaryFn` on the grid field (for example `sum`).
- Optionally, Grid Configuration at tab level (`Allow Summary Functions`: Yes, No or Default) or at system level.

## Differences with Classic

- Classic also hides the window summary row when the tab uses lazy filtering; the New UI does not support lazy
  filtering.
- JavaScript summary functions are not supported (see Decisions).

## Main files

| File | Role |
|---|---|
| `erp/modules/com.etendoerp.metadata/.../builders/TabGridSummary.java` | `allowSummaryFunctions` of the tab metadata |
| `packages/MainUI/utils/table/summaries.ts` | Dictionary defaults, client computation and value format |
| `packages/MainUI/hooks/table/useFieldSummaryDefaults.ts` | The tab's dictionary summaries, shared by grid and toolbar |
| `packages/MainUI/hooks/useTableStatePersistenceTab.tsx` | `defaultSummaries` while the tab has none of its own |
| `packages/MainUI/components/Table/SummaryRow.tsx` | The window summary row and `SummaryCellContent` (label and value), shared with process grids |
| `packages/MainUI/components/Table/index.tsx` | Window grid: defaults, server summaries, menus |
| `packages/MainUI/components/Toolbar/Menus/SaveViewMenu.tsx` | Standard view with the dictionary summaries |
| `packages/MainUI/components/ProcessModal/WindowReferenceGrid.tsx` | Process grid: client-side summaries in the table footer cells |

Related: [Saved views](../saved-views/README.md).
