# Links inside server messages (ETC-118)

A server message can carry links, as in Classic. The core writes them as
`<a onclick="OB.Utilities.openDirectTab('<tab id>', '<record id>')">`: for example, `InitBPCurrencyLnk`, the error of
processing a document whose business partner has no currency. The New UI shows the message with its formatting and
opens the record when the user clicks the link.

## Behaviour

| Content of the message | Result |
| ---------------------- | ------ |
| `openDirectTab` link with a record | Opens the window of the tab on that record |
| `openDirectTab` link without a record | Opens the tab in its grid, with its default filter, as from the menu |
| `openDirectTab` link with `command = "NEW"` | Opens a new record of the top tab of the window, whatever tab and record the link has |
| `openDirectTab` link with `criteria` | Opens the tab with its grid filtered (see [Filter of a link](#filter-of-a-link)) |
| `openDirectTab` link with a record and `direct = false` | The same, and going back to the grid shows its normal list instead of only that record |
| `http(s)` or `mailto` link | Opens in a new browser tab |
| `openDirectTab` in a `javascript:` address (`href="javascript:OB.Utilities.openDirectTab(…)"`) | The same as in an `onclick`. The address may be encoded (`%22`) |
| `openDirectTab` in the `onclick` of another tag (`span`, `li`, `td`…) | Its content becomes the link and the tag keeps its place. Not when the content is empty or has another link |
| Any other script (`onclick`, `javascript:`) | Removed: the text stays without an action, and the console has a warning with the message |
| `b i em strong br span p ul ol li code` | Kept, with their `class` |
| Any other tag or attribute | Removed |

A message can have several links, and each one opens its own record. The opened window follows the same rules as any
other window, such as the one about opening a window more than once.

When the record cannot be opened, nothing navigates and a warning says why:

| Cause | Message |
| ----- | ------- |
| The role has no access to the window or the tab | `OBUIAPP_NoAccess` |
| The tab or the record does not exist, the id is not valid, or the request fails | `ETMETA_RecordCannotBeOpened` |

Opening a link from a process closes its window, once the record is known to open.

The same rendering applies to process results, the process message bar (`view.messageBar`), save and delete errors,
callout messages, Classic process popups and the filter message of a grid.

## Filter of a link

The `criteria` argument filters the grid of the tab the link opens. The usual case is a process that shows the
documents it created:

```java
JSONObject criteria = new JSONObject("{operator: 'or', criteria: ["
    + "{fieldName: 'documentNo', operator: 'iEquals', value: '50012'},"
    + "{fieldName: 'documentNo', operator: 'iEquals', value: '50013'}]}");
JSONObject result = getResponseBuilder()
    .openDirectTab(tabId, null, Command.DEFAULT, criteria.toString(), false)
    .build();
```

- It accepts an object, its JSON (also escaped, as in Classic) or, in a link, the script that writes the object. It is
  read as data and never evaluated. A text that cannot be read is not applied and leaves a warning in the console.
- The whole criteria goes to the server as it came, so any field, operator and nesting works. Only a group without
  `operator` is completed, with `and`, as in Classic.
- It is added to the default filter of the tab, as in Classic. A message over the grid says that it is filtered, and the
  funnel button clears every filter.
- It wins over the filters of the default saved view of the user, whose columns and sort are still applied. A view the
  user picks afterwards replaces it.
- It is not stored in the address: reloading the page shows the normal list.

The `openDirectTab` **response action** of a process accepts the same `command` and `criteria`.

A `showMsgInView` listed after that action is a message for the window it opens, as in *Cancel and Replace*. It is shown
in its own toast, after the result of the process.

## Decisions

| Decision | Reason |
| -------- | ------ |
| A link in the text waits for the click | It is what Classic does. Before, the New UI closed the process and opened the first link by itself, so the user did not read the message |
| The `openDirectTab` **response action** of a process still navigates by itself | It is an instruction of the handler, not a text for the user. Classic does the same |
| The message is sanitized when it is rendered, in `ServerMessage` only | One place to review; the stores and the toasts keep the original text |
| The message becomes React nodes, without `dangerouslySetInnerHTML` | A message can include data typed by users, such as the name of a business partner |
| The filter of a link is kept as it came, not translated to the boxes of the columns | Some conditions have no equivalent there, such as a reference filtered by its id or an `or` between two columns. Translating them would show other records without notice |
| A toast with a record link stays until it is closed | The user needs time to read it and click |
| `openRecordLink` uses only the metadata and the window store | Toasts are rendered outside the user and window providers |
| The fixed "View Details" and "Check status" buttons were removed | They appeared in messages they did not belong to. The server text brings its own link |
| The help drawer keeps `sanitizeMessageHtml`, without links | It shows help, not server messages |

## Differences from Classic

- Classic runs any script of the message. The New UI only understands `OB.Utilities.openDirectTab`. To run other code
  from a message, a process script uses the `actions` of `view.messageBar.setMessage`
  (see [In-dialog message bar](../../process/definition/new-javascript-code.md)).
- Some arguments of `openDirectTab(tabId, recordId, command, position, criteria, direct, urlParams)` work in another way:

  | Argument | New UI |
  | -------- | ------ |
  | `command` | Only `NEW` changes something, as in Classic |
  | `criteria` | Filters the same records, but the conditions are not written in the boxes of the columns: a message says that the grid is filtered |
  | `position` | Ignored: an open window is replaced in its place and a new one goes last, according to the `AllowMultiTab` preference |
  | `direct` | Only `false` changes something, as in Classic. The parent tabs of a child tab still show only the parent record |
  | `urlParams` | Ignored: they restore a window from a Classic address |

A multi-record process that answers with one combined result shows only the counters, without links. This is the answer
of the server, so it is the same in Classic
(see [Multi-record processes](../process-execution/multi-record-processes.md)).

## Configuration

None. The text of `ETMETA_RecordCannotBeOpened` comes from the dictionary (`com.etendoerp.metadata`), with a local
fallback (`common.recordCannotBeOpened`) until the module is updated.

## Main files

In `packages/MainUI/`:

| File | Purpose |
| ---- | ------- |
| `components/ServerMessage.tsx` | Renders a message: the component to use for any text of the server |
| `utils/processes/definition/sanitizeHtml.ts` | `sanitizeServerMessage`: accepted HTML and conversion of the links |
| `utils/window/openDirectTabCall.ts` | Reads the arguments of the call, without running it |
| `utils/window/openRecordLink.ts` | Checks the access and the record, and opens the window |
| `utils/window/linkCriteria.ts` | Reads the `criteria` argument |
| `utils/window/newRecordWindowData.ts` | State of a window on a new record, shared with the `StartPage` preference |
| `hooks/navigation/useOpenRecordLink.ts` | Adds the warnings for the user |
| `utils/testUtils/serverMessages.ts` | Sample messages shared by the unit tests |

The end-to-end probe is PRCn (see the [catalogue](../../testing/playwright-e2e/README.md)).
