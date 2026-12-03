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
```

```json
{ "apiVersion": 1, "files": ["add-payment.js", "match-statement.js"] }
```

- `files` lists the scripts in load order. Only relative `.js` names are accepted: names with `..`, absolute
  paths or other extensions are rejected and logged.
- The folder is deployed like any other Classic web resource (`smartbuild`, module JARs). Classic does not load it.
- `apiVersion` is the extension API version the module was written for (default `1`). The New UI skips, and
  logs, a module that needs a newer version than it supports.
- A file runs once per opening of a process dialog, with the same script context the hooks receive (`OB`,
  `callAction`, `BigDecimal`, dialogs, message bar…). It registers functions under the Classic names:

```js
OB.ETRVS = OB.ETRVS || {};
OB.ETRVS.OnChange = OB.ETRVS.OnChange || {};

OB.ETRVS.OnChange.organizationOnChange = (item, view, form, grid) => {
  // the code that was in EM_ETMETA_ON_PARAMETER_CHANGE, unchanged
};
```

- Helpers that were in `EM_ETMETA_PAYSCRIPT_LOGIC` stay with their process: the generator wraps the hooks and the
  helpers of each process in its own function, so helpers of different processes never collide.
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

Manual (`M`) and custom-component processes never bind module scripts: they keep their current path.

Decision: a bound hook becomes a small delegating body (`(...args) => __runClassicHook(kind, path, args)`), not a
callable. Every existing hook path (standard execution, the Pick & Execute pre-submit validation, nested
processes, onRefresh after a nested process) already consumes string bodies, so they needed no change.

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

- Classic loads the files of `web/<package>/js/` once in the page; the New UI runs the `newui/` files once per
  dialog opening, on that dialog's `OB`, to keep openings isolated.
- Hooks registered by identifier have no Classic counterpart: Classic attaches that behaviour elsewhere (grid
  window tab and field functions).

## Main files

- Backend (`com.etendoerp.metadata`): `service/UiExtensionsService.java`; `builders/ProcessDefinitionBuilder.java`
  and `builders/ParameterBuilder.java` (Classic names in the process JSON); `AD_MESSAGE.xml`.
- Client: `utils/processes/definition/uiExtensions.ts` (loader), `uiExtensionFailures.ts`,
  `classicFunctionNames.ts` (precedence, delegating bodies, runner); `components/UiExtensionsPreloader.tsx`;
  `components/ProcessModal/ProcessDefinitionModal.tsx` and `hooks/useParameterChangeHooks.ts` (binding);
  `app/api/erp/[...slug]/route.ts` (revalidation); `packages/api-client/src/api/uiExtensions.ts`.
- Example module: `com.etendoerp.reportvaluationstock` (`web/com.etendoerp.reportvaluationstock/newui/`).
- Migration of the stored code to module files (generator and equivalence check):
  [module-scripts-migration.md](./module-scripts-migration.md).
