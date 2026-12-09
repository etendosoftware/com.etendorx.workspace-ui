# Process JavaScript Delivered by Modules (`web/<javaPackage>/newui/`)

A module delivers the New UI JavaScript of its Defined Processes as real files in its own repository, next to
its Classic JavaScript. The New UI loads them once per session and binds them to the processes through the
function names Classic already stores in the Application Dictionary. This replaces pasting the code into the
`EM_ETMETA_*` fields and exporting it to `com.etendoerp.metadata.template`
([exporting-process-js.md](./exporting-process-js.md)), which remains valid as the override and rollback path.

The hook signatures, the script context and the capabilities are the ones described in
[new-javascript-code.md](./new-javascript-code.md); this document covers only how the code is delivered, loaded
and bound.

## Delivery contract

```
<module>/web/<module java package>/newui/
  manifest.json
  <one or more .js files>
  <optional .css files of the module's components>
```

```json
{ "apiVersion": 1, "files": ["add-payment.js", "match-statement.js"], "styles": ["match-statement.css"] }
```

- `files` lists the scripts in load order. Only relative `.js` names are accepted: names with `..`, absolute
  paths or other extensions are rejected and logged.
- `styles` (optional) lists the style sheets the module's components need, with the same name rules (`.css`). They
  are added to the page once per session, as Classic loads the style sheets of its modules
  ([module-components.md › Styles](./module-components.md#styles)).
- The folder is deployed like any other Classic web resource (`smartbuild`, module JARs). Classic does not load it.
- `apiVersion` is the extension API version the module was written for (default `1`). The New UI skips, and
  logs, a module that needs a newer version than it supports.
- A file runs once per opening of a process dialog, with the same script context the hooks receive (`OB`,
  `callAction`, `BigDecimal`, dialogs, message bar…). It defines functions under the Classic names, with the Classic
  arguments ([Calling conventions](#calling-conventions)):

```js
OB.ETRVS = OB.ETRVS || {};
OB.ETRVS.OnChange = OB.ETRVS.OnChange || {};

OB.ETRVS.OnChange.organizationOnChange = function (item, view, form, grid) {
  // the same function as in the Classic file
};
```

- Helpers private to one process can be kept in its own function (`(() => { …helpers…; …functions… })();`), so
  helpers of different processes in the same file never collide.
- Core's own files are delivered by `org.openbravo.client.application`: the build minifies core's `web/` folder with
  an ES5-only compressor, which breaks modern code.
- Files run in module dependency order (core first), as Classic loads its global JavaScript, so a module can
  redefine a function of a module it depends on.

**Maintenance rule.** Every change to the Classic JavaScript of a process ships with the equivalent change to
its New UI file, in the same module.

## Binding: precedence

For every process hook (`onLoad`, `onProcess`, `onRefresh`) and parameter hook (`onParameterChange`,
`onGridLoad`):

1. its `EM_ETMETA_*` field, when it has code;
2. otherwise the Classic name of the same hook, resolved on the dialog's `OB`:

   | Hook | Classic field (JSON key) |
   |---|---|
   | onLoad | On Load Function (`loadFunction`) |
   | onProcess | Client Side Validation (`clientSideValidation`) |
   | onRefresh | On Refresh Function (`refreshFunction`) |
   | onParameterChange | On Change Function (`onChangeFunction`) |
   | onGridLoad | On Grid Load Function (`onGridLoadFunction`) |

3. only when the field and the Classic name are both empty, a function registered by identifier:
   `OB.NewUI.processes["<processId>"].<hook>` or `OB.NewUI.parameters["<parameterId>"].<hook>`. This covers
   hooks whose Classic behaviour does not come from those fields (for example grid-window selection functions).

Because the field wins, putting the code back in the field is an immediate rollback without a module release, and
every process that is not migrated yet keeps working.

A name or identifier is bound only when a module script defines it, so a process without a New UI
implementation keeps its current path (for example, an `onProcess` name without a function still runs the Java
handler). The exception is a Classic name while some module script failed to load: it is bound so that running
it reports the failing file.

Besides the five hooks, the same rule binds:

- **The handler of a manual process** (`uipattern = 'M'`): in Classic the *Handler* of the process is the name of a
  JavaScript function (`OB.AEATSII.send`) that the button calls instead of opening a dialog. When the process has no
  code in `EM_ETMETA_ONLOAD` / `EM_ETMETA_ONPROCESS` and a module file defines that function, the New UI runs it the
  Classic way ([Manual processes](#manual-processes)). With field code, the field code runs, as before.
- **The dictionary functions of a grid parameter:** the selection function (`AD_Tab.EM_OBUIAPP_Selection`), new-row
  function (`AD_Tab.EM_OBUIAPP_NewFn`, `newFn(grid)`) and remove function (`AD_Tab.EM_OBUIAPP_Removefn`,
  `removeFn(grid, rowNum, record)`) of its tab, and the validator (`AD_Field.EM_OBUIAPP_Validator`) and change
  function (`AD_Field.OnChangeFunction`) of its columns, called with their Classic arguments
  ([new-javascript-code.md › 8.5](./new-javascript-code.md#85-embedded-interactive-grid)). A validator or change
  function a script registers for a column from `onGridLoad` replaces the dictionary one.

Custom-component processes never bind module scripts: they keep their current path.

Decision: a bound hook becomes a small delegating body (`(...args) => __runClassicHook(kind, path, args,
convention)`), not a callable. Every existing hook path (standard execution, the Pick & Execute pre-submit
validation, nested processes, onRefresh after a nested process) already consumes string bodies, so they needed no
change.

## Calling conventions

Every hook path of the dialog calls its hook with the New UI arguments. The runner turns them into the arguments
the bound function expects, chosen by **how the function was bound** — never by inspecting the function (its
number of parameters is not reliable):

| Bound by | Convention | How the function is called |
|---|---|---|
| Classic name (fields of the table in [Binding: precedence](#binding-precedence)) | **Classic** | the arguments and `this` Classic passes (table below) |
| Identifier (`OB.NewUI.processes` / `OB.NewUI.parameters`) | **New UI** | the New UI arguments of [new-javascript-code.md](./new-javascript-code.md) |
| Handler of a manual process | **Manual** | `handler(params, standardWindow)`, `this = params` |
| Any, when marked with `OB.NewUI.newUiSignature(fn)` | **New UI** | the New UI arguments |

The Classic convention, hook by hook:

| Hook | Classic call | Notes |
|---|---|---|
| onLoad (`loadFunction`) | `fn(view)`, `this = view` | The process metadata is `view.processDefinition`. A returned value map is still applied, as in the New UI convention |
| onProcess (`clientSideValidation`) | `fn(view, actionHandlerCall, clientSideValidationFail, additionalInfo)`, `this = view` | See below |
| onRefresh (`refreshFunction`) | `fn(view)`, `this = view` | |
| onChange (`onChangeFunction`) | `fn(item, view, form, grid)` | Same in both conventions. Runs in the `OB.OnChangeRegistry` chain ([new-javascript-code.md › 8.6](./new-javascript-code.md#86-the-ob-namespace-shim)) |
| onGridLoad (`onGridLoadFunction`) | `fn(grid)`, `this = grid` | The view is `grid.view` |

**onProcess.** Classic ignores what `clientSideValidation` returns: the function decides, at once or later (after a
`confirm`, or in a server callback), by calling one of its two functions:

- `actionHandlerCall()` runs the process exactly as the standard execution (`view.executeProcess` with the pressed
  button's value, `additionalInfo.buttonValue`), and the dialog handles the response as any execution;
- `clientSideValidationFail()` stops: nothing runs, no message is added (the function shows its own, if any) and the
  dialog stays open. In a Pick & Execute it is the same: the grid is not posted.

A function that calls neither leaves the execution pending, as Classic leaves the buttons disabled.

```js
OB.ACME.Invoice.validate = function (view, actionHandlerCall, clientSideValidationFail) {
  if (!view.theForm.getItem('amount').getValue()) {
    view.messageBar.setMessage(isc.OBMessageBar.TYPE_ERROR, null, OB.I18N.getLabel('ACME_AmountRequired'));
    clientSideValidationFail();
    return;
  }
  isc.confirm(OB.I18N.getLabel('ACME_Confirm'), function (ok) {
    if (ok) {
      actionHandlerCall();
    } else {
      clientSideValidationFail();
    }
  });
};
```

**`OB.NewUI.newUiSignature(fn)`.** Marks a function written with the New UI arguments (`(process, view)` returning
`{ severity, text }`, `view.executeProcess()`…), so it gets them even when bound by a Classic name. The first files
delivered by modules use it where their code came from the `EM_ETMETA_*` fields, which was written for the New UI
convention. Code adapted from a Classic file does not need it.

**New UI-only results.** A function in either convention may still return the New UI results a hook path accepts:
an onLoad value map (`_filterExpressions`, `_gridSelection`…) or an onProcess `openUrl` / `directExecute` result.
They are extensions: Classic code never returns them.

### Manual processes

The handler of a manual process is called as Classic calls it, `handler(params, standardWindow)` with
`this = params`, with no parameter dialog (the dialog executes at once and closes when the handler finished; an
`async` handler is awaited):

| Argument | Contents |
|---|---|
| `params` | `paramWindow: true`, `processId`, `windowId`, `windowTitle`, `uiPattern: 'M'`, `actionHandler` (the handler), `button: { contextView, realTitle, closeProcessPopup() }`, `processOwnerView` |
| `params.button.contextView` / `processOwnerView` | the launching tab (its metadata, `tabId` and `getContextInfo()`), with `viewGrid.getSelectedRecords()` (the selected records), `viewGrid.refreshGrid()` and `refresh()` (fetch the tab's records again), `parentView.refresh()` (reloads the tabs above) and `messageBar.setMessage(type, title, text)` (shown as a window notification) |
| `params.button.closeProcessPopup()` | Classic closes the process popup and reloads the tab; a manual process has no popup of its own, so it reloads the tab |
| `standardWindow` | `openProcess(...)`, `view` / `activeView` (the launching tab, as above), `getProcessOwnerView(processId)`, `getView(tabId)` and `refresh()` |

An error the handler throws is shown in the dialog. Classic `params` members not listed here are not offered.

**Asynchronous handlers.** The dialog stays open (as a processing overlay) until the handler finished, and closes
afterwards. A handler that answers later (a confirmation, a server call, a popup it opens) **returns a promise that
settles when it is done**, so its messages still reach the window: a message shown after the dialog closed is lost.
The reloads of the launching tab (`refresh()`, `viewGrid.refreshGrid()`, `parentView.refresh()`) keep working after
the dialog closed, so a handler may reload the tab later (for example when a popup it opened is closed). A handler
that shows its own UI opens a module component and awaits it
([module-components.md](./module-components.md)).

## Writing a module file

A Classic file usually moves with few changes. The New UI file must not depend on SmartClient, which the New UI does
not run:

1. **Copy the functions the Application Dictionary names** (and the helpers they use) into
   `web/<javaPackage>/newui/<file>.js` and list it in `manifest.json`. Keep the Classic names and signatures.
2. **Leave SmartClient out.** Classes, popups and forms (`isc.ClassFactory.defineClass`, `isc.OBPopup`,
   `isc.DynamicForm`, `isc.OBGrid`…) cannot run, and a file that defines them at the top level fails to load,
   leaving every process of the file without its functions. Keep them in the Classic file only. The `isc` members
   the New UI offers are listed in
   [new-javascript-code.md › 8.13](./new-javascript-code.md#813-isc-utilities-and-the-processing-prompt); for a
   simple form, use `openDynamicForm` (8.12); for buttons in a grid row, `grid.setRowActions` (8.4); for a popup of
   its own (a scanner, a chooser, a custom grid), write a module component and open it with `openComponent`
   ([module-components.md](./module-components.md)).
3. **Replace the SmartClient methods of arrays and strings with the native ones.** SmartClient adds methods to every
   array and string, and Classic code uses them without noticing. In the New UI they throw — or, worse, `find` and
   `findIndex` exist natively with another meaning and return `undefined` without an error:

   | SmartClient | Native |
   |---|---|
   | `array.add(item)` | `array.push(item)` |
   | `array.addList(items)` | `array.push(...items)` |
   | `array.addAt(item, index)` / `array.removeAt(index)` | `array.splice(index, 0, item)` / `array.splice(index, 1)` |
   | `array.duplicate()` | `[...array]` |
   | `array.intersect(other)` | `array.filter((item) => other.includes(item))` |
   | `array.sortByProperty('p', true)` | `array.sort((a, b) => (a.p > b.p ? 1 : -1))` |
   | `array.getProperty('p')` | `array.map((item) => item.p)` |
   | `array.find('p', value)` / `array.findIndex('p', value)` | `array.find((item) => item.p === value)` / `array.findIndex(...)` |
   | `array.first()` / `array.last()` | `array[0]` / `array.at(-1)` |
   | `array.contains(item)` / `text.contains(part)` | `array.includes(item)` / `text.includes(part)` |

4. **Do not rely on state between openings.** The file runs again on every opening of a dialog, on a new `OB`
   ([Differences with Classic](#differences-with-classic)): a cache or counter kept in `OB.<Module>` starts empty
   each time. Code at the top level of the file should only define functions and constants.
5. **Messages are plain text with links as actions.** The message bar sanitizes HTML (only formatting tags are kept)
   and drops inline `onclick`: links go in the `actions` of the message
   ([new-javascript-code.md › 8.2](./new-javascript-code.md#82-in-dialog-message-bar--severity-constants)).
6. **Check the file** with the migration tooling ([module-scripts-migration.md](./module-scripts-migration.md)):
   - `migrate.cjs lint` reports every SmartClient method and `isc` member the file still uses, with the native
     replacement. It does not report `.add(`, which `BigDecimal` also has: review those by hand.
     `lint --print-eslint` prints the same rules as ESLint `no-restricted-syntax` entries for the
     `**/web/*/newui/*.js` override of the module's `.eslintrc.json` (`etendo_core` already has it);
   - `migrate.cjs inventory` lists the Classic script API a module's JavaScript uses that the New UI does not offer
     yet, the most used first, so a missing API shows up before the manual tests. An API that is missing throws
     `"<api> is not implemented yet"` when used.

## Loading and cache

- `GET /meta/ui-extensions` (`UiExtensionsService` in `com.etendoerp.metadata`) returns the active modules with a
  valid manifest, in dependency order, with the code inline. An invalid manifest, name or a missing file is
  logged and skipped: one broken module never breaks the response.
- The response carries an ETag computed from module and version plus the path, size and modification time of
  every manifest and script, without reading the scripts; `Cache-Control: private, no-cache`; `304` when
  `If-None-Match` matches. The Next.js proxy revalidates this route like the window, tab and menu definitions
  (no Data Cache). A reload costs a `304`; a deployed change (`smartbuild`) is picked up on the next reload, with
  no New UI rebuild and no Tomcat restart.
- The client requests the scripts once per session in the background as soon as the session is usable
  (`UiExtensionsPreloader`), shares that request with every dialog and forgets it on logout.
- Every opening of a dialog gets its own `OB`, so no state leaks between openings or processes. The files run
  after the process module scope, so registering never re-runs or resets it.
- A dialog that opens before the scripts arrive waits for them before running its `onLoad`.
- The style sheets of the manifests (`styles`) are added to the page when the scripts arrive, one `<style>` per
  sheet (`data-newui-module-style="newui/<javaPackage>/<file>"`), and removed on logout.

**Testing locally:** change the file under `web/<javaPackage>/newui/`, run `smartbuild` and reload the page.

## Errors

| When | What happens |
|---|---|
| Scripts arrive | each file is compiled once without running it; a file with a syntax error is left out and logged with module and file; the others keep working |
| After login | roles whose user level includes System or Client get a notification naming module, file and error (`ETMETA_NewUIScriptsBroken`) |
| A file registers its functions | an error is recorded and logged |
| A bound hook throws or rejects | the error is shown in the process message bar (`ETMETA_NewUIHookFailed`) and thrown again, so the hook path keeps its flow; for onProcess its own error handling shows it |
| A bound name has no function and a file failed | the message bar names the failing file (`ETMETA_NewUIHookUnavailable`) |
| A Classic name has no function and every file loaded | console warning only (Classic parity: a dangling name is ignored, e.g. Process Shipment's `onChangeDocumentAction`) |

Files are named `newui/<javaPackage>/<file>` in the browser developer tools (`sourceURL`), so they can be debugged
like real files. The texts come from `AD_Message` (module `com.etendoerp.metadata`); a message added or changed is
seen on the next reload ([labels catalog](../../features/labels-catalog/README.md)).

## Differences with Classic

| Area | Classic | New UI |
|---|---|---|
| Loading | the files of `web/<package>/js/` load once in the page, on one global `OB` | the `newui/` files run once per dialog opening, on that dialog's `OB`: no state survives between openings, and one dialog cannot affect another |
| SmartClient | classes, popups, forms and cell components (`clientclass`) | not available: `openDynamicForm`, `grid.setRowActions`, module components ([module-components.md](./module-components.md)) and the declarative capabilities of [new-javascript-code.md](./new-javascript-code.md) cover them |
| Arrays and strings | SmartClient methods on every array and string | native methods only ([Writing a module file](#writing-a-module-file)) |
| Messages | HTML, inline `onclick` | sanitized HTML; links as message actions |
| Text parameter change | fires when the field loses the focus | fires while typing, after a 250 ms pause: a change function that shows a message shows it sooner |
| Window customizations | window field changes, toolbar buttons, form `clientclass` displays, standard view extensions | not loaded by this mechanism, which covers the JavaScript of the Defined Processes only |
| Grid selection | `selectionChanged` fires inside `selectRecord`; scripts override `userSelectAllRecords` to recompute once | a script's `selectRecord` / `deselectRecord` notify inside the call too; the user's toggles after the grid updates, with `{ bulk }` for a change of several rows |
| Grid writes and validators | `setEditValue` runs no change function; a rejected value is kept and marked | the same: the column's change function does not run on a script's write, and a rejected value is kept, marked, and keeps Done disabled |
| Grid internals | SmartClient grid internals (`savedData`, `editedSelectedRecords`, method overrides with `Super`) | `dataProperties.transformData`, `dataSource = null`, the filter editor and `removeRecordClick` with `this.Super` are offered; other internals and overrides are not |
| Hooks by identifier | — | `OB.NewUI.processes[id]` / `OB.NewUI.parameters[id]` have no Classic counterpart: they are for New UI code with no Classic name |

## Main files

- Backend (`com.etendoerp.metadata`): `service/UiExtensionsService.java` (scripts and style sheets); `builders/ProcessDefinitionBuilder.java`
  and `builders/ParameterBuilder.java` (Classic names in the process JSON); `AD_MESSAGE.xml`.
- Client: `utils/processes/definition/uiExtensions.ts` (loader), `uiExtensionFailures.ts`,
  `classicFunctionNames.ts` (precedence, delegating bodies, runner), `hookConventions.ts` (calling conventions),
  `manualHandler.ts` (manual processes), `gridDictionaryHooks.ts` (grid dictionary functions),
  `registryNames.ts` (`OB.NewUI` names and the `newUiSignature` marker), `moduleComponentStore.ts` (module
  components); `components/ProcessModal/moduleComponents/` (component host and kit);
  `components/UiExtensionsPreloader.tsx`;
  `components/ProcessModal/ProcessDefinitionModal.tsx`, `hooks/useParameterChangeHooks.ts` and
  `WindowReferenceGrid.tsx` (binding);
  `app/api/erp/[...slug]/route.ts` (revalidation); `packages/api-client/src/api/uiExtensions.ts`.
- Example modules: `com.etendoerp.reportvaluationstock` (`web/com.etendoerp.reportvaluationstock/newui/`);
  module components in `org.openbravo.warehouse.pickinglist`, `org.openbravo.warehouse.packing` and
  `com.etendoerp.etendorx`.
- Tooling to adapt Classic code (lint, API inventory, migration skill):
  [module-scripts-migration.md](./module-scripts-migration.md); style sheets of module components:
  `scripts/ui-extensions/module-css.mjs`.
