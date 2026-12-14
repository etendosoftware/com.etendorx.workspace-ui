---
name: migrate-classic-js-to-new-ui
description: Adapt the classic UI (SmartClient) JavaScript of an Etendo Defined Process to a New UI module file (web/<java package>/newui/) that reproduces its behavior. Use when asked to migrate, port or adapt classic UI process JavaScript, OB.* process functions, isc / SmartClient code or a web/<package>/js/ file of an Etendo module to the new Etendo UI, or to find out which processes of an Etendo installation still have to be migrated.
---

# Migrate process JavaScript from the classic UI to the Etendo New UI

You adapt the JavaScript of Etendo **Defined Processes** from the classic UI, where it runs on SmartClient, to the
**New UI**, which runs plain JavaScript against an emulation of the classic UI script API. The output is a New UI
**module file**: `web/<java package>/newui/<file>.js` plus its `manifest.json`, in the same module as the classic UI
file. The New UI is available from Etendo 27.

Your goal is **behavioral parity**: what the classic UI code does to the interface (values, value lists, visibility,
required and read-only state, messages, grid selection, filters and totals, focus, what is sent to the server and what
is refreshed afterwards) must happen the same way in the New UI. You **adapt** the code, you do not copy it: keep the
classic UI structure, names and logic where the New UI supports them, and rewrite what it does not support so that the
effect is the same. Prefer an honest "this cannot be reproduced yet, X is missing" over code that looks migrated but
behaves differently.

### Two files per customization

The file in `js/` is **not modified and not replaced**, because the classic UI still uses it. The module ends up with
two files for the same customization, `web/<java package>/js/<file>.js` and `web/<java package>/newui/<file>.js`. A
later change of behavior must be made in both. The New UI module file is the only place for this code: do not put
migrated code in Application Dictionary fields.

## Start from an installation

When the user does not name a file or a process (for example, "what is left to migrate?" or "prepare this installation
for the New UI"), find the work first. `newui-check.cjs`, next to this file, only needs Node.js and changes nothing:

```bash
node <folder of this skill>/newui-check.cjs pending --erp <etendo root> [--module <java package>] [--json]
```

It reads the dictionary the modules export, not the database: ask the user whether processes were changed in the
database without `./gradlew export.database`. If you cannot run commands, ask the user for its output.

1. **Show the plan** before writing any file: the processes by group, in the order of the report (`DIRECT`, `REWRITE`,
   `COMPONENT`, `REVIEW`), with one line on what each one needs. The groups are estimates: read the functions before you
   promise anything about a process. Functions in the same classic UI file are best migrated together.
2. Report apart the names that no file defines (`NOT FOUND`: wrong in the dictionary, do not invent the function) and
   the functions of windows (`WINDOWS`: out of the scope of this skill).
3. **Migrate one process at a time** with the [Procedure](#procedure), starting where the user says or with the first
   one. Stop after each one so the user can validate it in the dialog.
4. Run `pending` again at the end: the functions you migrated must no longer be listed.

## Inputs

1. The classic UI file (`modules/<module>/web/<java package>/js/<file>.js`). Read it whole.
2. The functions the Application Dictionary binds for each process of the file. Ask the user for them, or for the
   process ids, when they are not evident; `newui-check.cjs pending` also lists the ones not migrated yet. They are:
   - Process (`OBUIAPP_Process`): **On Load Function**, **Client Side Validation** (onProcess), **On Refresh
     Function**; for a **Manual** process (UI pattern `M`), its **Handler** (a JavaScript function name).
   - Parameter (`OBUIAPP_Parameter`): **On Change Function**, **On Grid Load Function**.
   - Tab of a grid parameter's window reference: the **selection function** (`AD_Tab.EM_OBUIAPP_Selection`).
   - Field of that tab: the column **validator** (`AD_Field.EM_OBUIAPP_Validator`) and **On Change Function**.

   A function in the file that no dictionary field, and no other migrated function, reaches is dead code for the
   New UI: leave it out (when in doubt, keep it).

## Procedure

1. **Inventory.** List every function the dictionary names, the helpers, constants and state they use, and every
   API they call (`view.*`, `form.*`, `item.*`, `grid.*`, `OB.*`, `isc.*`, array and string methods).
2. **List the behavior.** For each function, write down what it does to the interface and to the server request,
   step by step (for example: "on change of Organization, fills General Ledger and hides the Dimensions section";
   "on load, selects every row and writes the total of each account"). This list is the target of the adaptation
   and the basis of the test checklist.
3. **Check coverage** against [Supported API](#supported-api). Classify each API as supported, needs a rewrite
   (SmartClient, see [Rewrites](#rewrites)) or **unsupported**. If something is unsupported and its effect cannot be
   reproduced with supported APIs, **stop**: report what is missing, where it is used and which behavior of step 2
   would be lost. Do not invent APIs and do not stub them.
4. **Write the New UI file.** Keep the functions with their **names, arguments and `this`** (the New UI calls them as
   the classic UI does: [Calling conventions](#calling-conventions)) and adapt their bodies: keep what is supported as
   it is, and rewrite the rest with supported APIs that produce the same effect ([Rewrites](#rewrites)). Keep comments
   that still apply.
5. **Write or update `manifest.json`**: `{ "apiVersion": 1, "files": ["<file>.js"] }` (files in load order).
6. **Self-check**: the file parses as an ES2021 script; no top-level SmartClient code; no SmartClient array or string
   methods; every name the dictionary binds is defined; every behavior of step 2 is reproduced; nothing reads state
   that the classic UI kept between openings (see [Rules](#rules)).
7. **Deliver**: the file and the manifest, a list of the adaptations you made against the classic UI and why, the
   behaviors you could not reproduce, the APIs you could not verify, and a **manual test checklist** (one line per
   behavior of step 2: action in the dialog → expected result, the same in the classic UI and in the New UI).

If the classic UI code has an evident bug (for example, a namespace reset that wipes functions defined by another
file, or a condition that is always true), do not silently fix it or reproduce it: point it out in the delivery and
let the user decide.

### Check the result

`newui-check.cjs`, next to this file, checks the New UI files of a module. It only needs Node.js. If you can run
commands, run it after writing the file and fix what `lint` reports; otherwise, give the user the commands:

```bash
node <folder of this skill>/newui-check.cjs lint --erp <etendo root> --module <java package>
node <folder of this skill>/newui-check.cjs inventory --erp <etendo root>
```

`inventory` lists the APIs the modules' JavaScript uses that the New UI does not offer yet. Then tell the user to run
`./gradlew smartbuild`, reload the New UI page and go through the checklist.

## Calling conventions

Functions bound by their name are called as the classic UI calls them:

| Function | Call |
|---|---|
| On Load Function | `fn(view)`, `this = view`. Process metadata: `view.processDefinition` |
| Client Side Validation (onProcess) | `fn(view, actionHandlerCall, clientSideValidationFail, additionalInfo)`, `this = view`. Call `actionHandlerCall()` to run the process (the dialog shows its result) or `clientSideValidationFail()` to stop (no message added; the dialog stays open). Calling neither leaves it pending, as in the classic UI |
| On Refresh Function | `fn(view)`, `this = view` |
| On Change Function (parameter) | `fn(item, view, form, grid)` |
| On Grid Load Function | `fn(grid)`, `this = grid`; the view is `grid.view`. Runs on every data delivery, including empty ones and each new page |
| Grid selection function | `fn(grid, record, state)` per row selected or deselected |
| Column validator | `fn(item, validator, value, record)`; return `false` to reject the value |
| Column On Change Function | `fn(item, view, form, grid)`; `item.record` is the row |
| Manual process Handler | `handler(params, standardWindow)`, `this = params`; no dialog. `params.button.contextView` / `params.processOwnerView`: the launching tab (`tabId`, `getContextInfo()`, `viewGrid.getSelectedRecords()`, `viewGrid.refreshGrid()`, `refresh()`, `parentView.refresh()`, `messageBar.setMessage(type, title, text)`); `params.button.closeProcessPopup()` reloads the tab; `standardWindow`: `openProcess`, `view`, `activeView`, `getProcessOwnerView(processId)`, `getView(tabId)`, `refresh()`. An `async` handler is awaited: a handler that answers later (confirm, server call) must return a promise that settles when it is done, or its messages are lost |

`OB.OnChangeRegistry.register(processId, '<column name>', fn, id)` adds change functions to a parameter
(ascending `fn.sort`, default 100; the dictionary function is `'default'` with sort 50; returning `false` stops
the chain).

Do **not** wrap classic UI functions in `OB.NewUI.newUiSignature(...)`: that marker is only for code written with the
New UI arguments (`(process, view)`).

## Rules

- **The file runs once per dialog opening, on a fresh `OB`.** Nothing survives between openings or between processes.
  Top-level code must only define namespaces, functions and constants: no SmartClient calls, no DOM access, no
  requests. Classic UI code that caches data in `OB.<Module>` across openings still works, but recomputes each time;
  code that **depends** on state from a previous opening cannot be migrated as is: report it.
- Define namespaces defensively: `OB.ACME = OB.ACME || {};`.
- Each file runs on its own: top-level constants of one file are not visible in another. Share helpers through the
  module's `OB` namespace, defined in a file listed earlier in the manifest.
- Never rewrite money math with `Number` / `parseFloat`: keep `BigDecimal`.
- Keep `OB.I18N.getLabel` for texts; do not hardcode translated text.
- Values forwarded to a Java handler must be real types: `undefined` keys disappear from JSON (use `Boolean(x)`).
- Messages are sanitized: only formatting tags are kept; inline `onclick` is dropped. Put links in the `actions`
  argument of `messageBar.setMessage(type, title, text, actions)`.
- A text parameter's change function fires while the user types (after a short pause), not on blur.

## Rewrites

### SmartClient array and string methods

They throw in the New UI, or (`find`, `findIndex`) silently return `undefined`:

| SmartClient | Native |
|---|---|
| `a.add(x)` | `a.push(x)` (check it is an array: `BigDecimal.add` is fine) |
| `a.addList(xs)` | `a.push(...xs)` |
| `a.addAt(x, i)` / `a.removeAt(i)` | `a.splice(i, 0, x)` / `a.splice(i, 1)` |
| `a.duplicate()` | `[...a]` |
| `a.intersect(b)` | `a.filter((x) => b.includes(x))` |
| `a.sortByProperty('p', true)` | `a.sort((x, y) => (x.p > y.p ? 1 : -1))` |
| `a.getProperty('p')` | `a.map((x) => x.p)` |
| `a.find('p', v)` / `a.findIndex('p', v)` | `a.find((x) => x.p === v)` / `a.findIndex((x) => x.p === v)` |
| `a.first()` / `a.last()` | `a[0]` / `a.at(-1)` |
| `a.contains(x)` / `s.contains(t)` | `a.includes(x)` / `s.includes(t)` |
| `isc.isA.Array(x)` etc. | supported as is |

### SmartClient UI

| Classic UI | New UI |
|---|---|
| `isc.ClassFactory.defineClass(...)` cell component for grid rows (`clientclass`) | `grid.setRowActions((record) => ({ buttons: [...] }))` from On Grid Load, if the component is buttons; otherwise unsupported: report it |
| Popup form (`isc.OBPopup` + `isc.DynamicForm`) of plain fields | `await openDynamicForm({ title, fields: [{ name, label?, inputType: 'TEXT' \| 'CHECK' \| 'LIST', defaultText?, defaultCheck?, refList?, defaultValue? }] })` → values or `null` (`name` is the form key: an id; the text goes in `label`) |
| Popup with its own layout or behaviour (`isc.OBPopup` subclass, scanner, custom grid, chooser) | a module component: `OB.NewUI.components.register('<PREFIX>_Name', function (props) { ... })` (a React function component that returns a `props.kit.html` template built with `props.kit.ui`) and `await openComponent('<PREFIX>_Name', props)` from the handler. Layout in a plain CSS file with class names prefixed by the module, declared in the manifest `styles`; do not use Tailwind classes (the New UI only includes the ones its own code uses) |
| `isc.confirm(msg, cb)`, `isc.ask`, `isc.warn`, `isc.say` | supported as is (callback or promise) |
| `isc.showPrompt(msg)` / `isc.clearPrompt()` | supported as is, with text only: drop the loading image (`isc.Canvas.imgHTML(...)`) from the message |
| `grid.selectionChanged = fn` (per row, `this = grid`, `this.Super(...)`) | from On Grid Load: `grid.onSelectionToggle((record, state) => fn.call(grid, record, state))` (`grid.Super` exists and does nothing for this name) |
| `grid.data[0]` (ResultSet index) | `grid.getRecord(0)` |
| Writing a grid record (`record.amount = x`) outside a selection function | `grid.setEditValue(grid.getRecordIndex(record), 'amount', x)` (a selection function's writes on its record are kept) |
| Any other `isc.*` | unsupported: rewrite with plain JavaScript or report |
| `OB.Utilities.getLocationUrlWithoutFragment() + 'web/...'` opened with `window.open` | from onProcess, return `{ type: 'openUrl', url: '/web/...', erpHosted: true }` (`closeModal`, `windowFeatures`, `refreshOnClose: true` to refresh the launching tab when the window closes); `window.open` of an external URL also works |

## Supported API

Anything not listed throws `"<api> is not implemented yet"` when used (or is `undefined`).

- **view**: `theForm`, `messageBar`, `getContextInfo()`, `callerField`, `windowId`, and the launching tab's classic UI
  view as `parentWindow.view`, `parentWindow.activeView`, `processOwnerView` and `sourceView` (`tabId`,
  `getContextInfo()`, `viewGrid.getSelectedRecords()`, `lastRecordSelected`,
  `messageBar.setMessage(type, title, text)`, `refresh()`, `viewGrid.refreshGrid()`, `viewForm.refresh()`,
  `parentView.refresh()`), `parentWindow.windowId`, `parentWindow.view.standardWindow.openProcess(params)`,
  `processDefinition`, `getView(tabId)`, `refresh()`, `handleReadOnlyLogic()`, `handleButtonsStatus()`,
  `fireOnPause(id, fn, ms)`, `selectAllRecords()`, `getSelection()`, `openProcess(params)`,
  `standardWindow.openProcess(params)`, `popupButtons.members` (each with `_buttonValue`, `title`, `hide()`, `show()`,
  `setDisabled(b)`, assignable `action`; also as `popupButtons.members[0].members`), `okButton.isEnabled()` /
  `enable()`, `cancelButton`, `parentElement.parentElement.closeButton` / `closeClick()`,
  `executeProcess(buttonValue?)` (onProcess only). Launch data: `selectedRecords`, `recordIds`, `tabId`, `tableId`,
  `parentRecord`, `buttonValue`, `entityName`, `viewGrid` (also as `hookData.*`), and `onRefreshFunction(view)` (the
  caller's refresh, run after a process opened from a field). Properties a script sets on `view` are shared by every
  hook of the dialog.
- **form** (`view.theForm`): `getItem(name)` (by column name, display name or key; a field group id gives the
  section: `show()`, `hide()`, `expandSection()`, `collapseSection()`, `isVisible()`), `getValue(name)`,
  `getValues()` / `values` (keyed by column name too), `getField(nameOrIndex)`, `getFields()`, `hideItem(name)`,
  `addField`, `removeField`, `focusInItem(itemOrName)`, `redraw()`, `markForRedraw()`, `paramWindow` (the view).
- **item**: `name` (the **column name**, e.g. `depositamt`), `paramId`, `getValue()` (numbers for numeric
  parameters), `setValue(v)`, `getElementValue()`, `clearValue()`, `setValueFromRecord({ id, _identifier })`,
  `setValueProgrammatically(v)`, `getFirstOptionValue()`, `setRequired(b)`, `setDisabled(b)`, `title` /
  `setTitle(t)`, `valueMap` (read, assign, or assign one key) / `setValueMap(map)` / `getValueMap()` (an array of
  `{ id, value, label }` also readable as `map[id]`), `show()`, `hide()`, `isVisible()`, `visible` (read or
  assign), `redraw()`, `refreshDisplayValue()`, `resetValue()`, `setDateParameterValue(date)`, `textBoxStyle`,
  `fetchData(callback)` (a selector asks for its options again), `canvas.viewGrid` (grid parameters). A multi
  selector's `getValue()` is the array of selected ids. The same item object in every hook: properties set on it are kept. Grid
  column items also have `record`, `grid`, `view`, `rowNum`, `columnName`.
- **grid**: `ID`, `parameterName`, `view`, `getSelectedRecords()`, `getSelectedRecord()`, `selectedIds`,
  `selectRecord` / `deselectRecord` (index or record; the selection function runs inside the call, as in the classic
  UI), `selectSingleRecord`, `deselectAllRecords`, `userSelectAllRecords`, `selectAllRecords`, `getSelection`,
  `pneSelectedRecords`, `parentElement.messageBar`, `filterEditor.getEditForm().getValues()`,
  `setFilterEditorCriteria(values)`, `filterByEditor()`, `dataSource = null` / `= dataSourceOrig` (hold and release
  the requests), `dataProperties.transformData = fn`, `removeRecordClick = fn` with
  `this.Super('removeRecordClick', rowNum, record)`, `getRecord(i)`, `getRecordIndex(r)`, `getEditedRecord`,
  `setEditValue`, `getEditValues`, `getEditedCell`, `getData()`, `data` (`localData`, `allRows`, `cachedRows`,
  `totalRows` — `cachedRows < totalRows` while more pages remain — `getLength()`, `get(i)`, `getRange(start, end)`: a
  range past the loaded rows asks for the next page, which arrives in the next On Grid Load), `getTotalRows()`,
  `invalidateCache()`, `refreshGrid()`, `fetchData()`, `getCriteria()`, `setCriteria(c)`, `addSelectedIDsToCriteria`,
  `disable()`, `enable()`, `setAutoFitFieldWidths` / `autoFitFieldWidths` (no-ops), `show()`, `hide()`, `fireOnPause`,
  `setRowActions`, `setRecordComponent`, `getFieldByColumnName`, and the subscriptions `dataArrived`,
  `selectionChanged` (the whole selection), `onSelectionToggle` (per row: `(record, state, { bulk })`),
  `onRecordChange` (or `recordChange = fn`), `setColumnOnChange`, `setColumnValidator` (registered from On Grid Load;
  `setColumnOnChange` / `setColumnValidator` replace the dictionary function of that column). A script's
  `setEditValue` runs no column change function; a value a validator rejects is kept, marked, and keeps Done disabled.
  Properties set on a grid are kept for that grid in the dialog. The tab's new-row (`newFn(grid)`) and remove-row
  (`removeFn(grid, rowNum, record)`) functions are bound by their classic UI names.
- **OB**: `I18N.getLabel(key, params)`, `I18N.getLabelFromServer(key, params, object, property)`,
  `PropertyStore.get/set`, `Format.default*`, `Utilities.Number.JSToOBMasked`,
  `Utilities.Action.set/execute/executeJSON` (a registered action gets `paramObj._processView`, also for the response
  actions of an execution), `Utilities.generateRandomString`, `Utilities.encodeXMLEscape`,
  `Utilities.getLocationUrlWithoutFragment`, `Application.contextUrl`, `Constants.*` (classic UI values),
  `MessageBar.TYPE_*`, `RemoteCallManager.call(handler, data, requestParams, callback)` (classic UI callback
  `(response, data, request)`; when the handler throws, the platform shows the classic UI's "Error occured: …" warning
  and then calls the callback without data, so the script must not add its own message),
  `Datasource.create(config).fetchData(criteria, callback)`, `User.id` / `name` / `userName`, `OnChangeRegistry`,
  `Styles.*`, `TestRegistry.register` (no-op) / `registry` (empty).
- **isc**: `confirm`, `ask`, `warn`, `say`, `OBMessageBar.TYPE_*`, `isA`, `addProperties`, `clone`,
  `shallowClone`, `showPrompt`, `clearPrompt`, `OBRestDataSource.getDummyCriterion()`, `OBTextItem.create(props)`.
- **Globals**: `BigDecimal` (classic UI API: `add`, `subtract`, `multiply`, `divide(d, scale, mode)`, `compareTo`,
  `signum`, `negate`, `abs`, `setScale`, `prototype.ZERO/ONE/ROUND_HALF_UP`), `openDynamicForm`, `openComponent`,
  `callAction`, `callDatasource`, `callServlet`, `confirm`, `warn`, `say`, `messageBar`.

## Example

Classic UI (`js/acme-invoice.js`):

```javascript
OB.ACME.Invoice.validate = function (view, actionHandlerCall, clientSideValidationFail) {
  var lines = view.theForm.getItem('lines').canvas.viewGrid.getSelectedRecords();
  if (!lines.find('status', 'OK')) {
    view.messageBar.setMessage(isc.OBMessageBar.TYPE_ERROR, null, OB.I18N.getLabel('ACME_NoValidLine'));
    clientSideValidationFail();
    return;
  }
  actionHandlerCall();
};
```

New UI (`newui/acme-invoice.js`): the same function; only the SmartClient `find` changes.

```javascript
OB.ACME = OB.ACME || {};
OB.ACME.Invoice = OB.ACME.Invoice || {};

OB.ACME.Invoice.validate = function (view, actionHandlerCall, clientSideValidationFail) {
  var lines = view.theForm.getItem('lines').canvas.viewGrid.getSelectedRecords();
  if (!lines.find((line) => line.status === 'OK')) {
    view.messageBar.setMessage(isc.OBMessageBar.TYPE_ERROR, null, OB.I18N.getLabel('ACME_NoValidLine'));
    clientSideValidationFail();
    return;
  }
  actionHandlerCall();
};
```

## Out of scope

- Window customizations (window field changes, toolbar buttons, form displays, standard view extensions): this
  skill covers the JavaScript of Defined Processes only.
- Changing the New UI, the classic UI file or the Application Dictionary: you only write the `newui/` file and its
  manifest.
