# Process-Definition JavaScript in the New UI — Architecture & Migration Guide

## 1. Purpose & audience

Etendo Classic lets a *Defined Process* (an `OBUIAPP_Process` record, optionally with
`OBUIAPP_Parameter` children) carry hand-written JavaScript that customizes the process dialog:
pre-filling fields when it opens, validating and transforming input as the user types, gating
execution behind confirmation dialogs, showing in-dialog banners, launching nested processes, and
post-processing the server response. In Classic this JavaScript runs inside the SmartClient runtime.

The new Next.js UI (`client/packages/MainUI`) reproduces that behavior **without SmartClient**. A
process dialog is a React component; the custom JavaScript is stored as text in metadata columns,
compiled at runtime, and executed against a curated context that emulates the Classic APIs the scripts
expect. Combined with a generic metadata endpoint in the `com.etendoerp.metadata` backend, this makes
the capability **fully metadata-driven and process-agnostic**: any process becomes scriptable by
populating its columns — no per-process code in the UI.

This document describes the **what, why, and how** of that runtime. It is the authoritative reference
for two audiences:

- **Engineers** maintaining or extending the process-script runtime.
- **A migration agent** (human or AI) that reads a Classic `.js` file and emits the equivalent
  migrated code to paste into the metadata columns. Section 10 is the actionable playbook for that
  audience.

After changing the stored JavaScript of a process, export it to `com.etendoerp.metadata.template` so it reaches
other environments: see [exporting-process-js.md](./exporting-process-js.md).

The recommended place for the migrated code is now a file in the module that owns the process
(`web/<javaPackage>/newui/`), bound by the Classic function names; the metadata columns remain the fallback and
override. See [module-scripts.md](./module-scripts.md).

**Two calling conventions.** The signatures this document gives for each hook (`(process, view)` for onLoad and
onProcess, `(grid, view, parameters)` for onGridLoad) are the **New UI convention**: the one the metadata columns and
the functions registered by identifier under `OB.NewUI` receive. A function a module file defines under a **Classic
name** is called with the **Classic convention** instead — the arguments and `this` Classic passes, so a Classic
function moves to the New UI unchanged (see
[module-scripts.md › Calling conventions](./module-scripts.md#calling-conventions)). Everything else in this
document (the `view`, `form`, `item` and `grid` objects, `OB`, the capabilities) is the same in both conventions.

**Companion document.** This file describes the *platform*. The per-process inventory — which
processes are in scope, which hook points each uses, and the QA acceptance criteria — lives in
[`process-definition-js-testing.md`](./process-definition-js-testing.md) and is the authority for *what
to migrate and test*. This document does not duplicate that inventory.

---

## 2. Background & objective

### 2.1 The five Classic hook points

A Classic Defined Process attaches behavior at up to five points. The new UI maps each to a metadata
column (Section 5):

| # | Classic hook | Fires when | Scope |
|---|---|---|---|
| 1 | `onLoadFunction` | The process dialog opens | Process |
| 2 | `onProcessFunction` | The user presses the execute/OK button | Process |
| 3 | `onRefreshFunction` | The dialog needs to re-pull data (e.g. after a nested process closes) | Process |
| 4 | `onChangeFunction` | A parameter's value is committed | Parameter |
| 5 | `onGridLoadFunction` | An embedded grid parameter finishes loading rows | Parameter |

Beyond these entry points, a Classic process file is a *single JavaScript module*: the entry points
call shared helpers, constants, and closure state declared in the same file by bare name. The new UI
reproduces this with a dedicated "module scope" column (Section 6.4).

### 2.2 Objective: behavioral parity through metadata

The goal is **behavioral parity**: a migrated process behaves the same as its Classic counterpart,
with the JavaScript living in metadata rather than in a SmartClient module. The runtime therefore
provides, for migrated scripts:

- The same **hook signatures** and firing semantics.
- A **`view` object** that mirrors the SmartClient `OBStandardView` surface the scripts read and call.
- An **`OB.*` namespace shim** and `isc.*` dialog helpers that mirror the Classic globals.
- **HTTP helpers** that reach the same backend handlers and datasources.

Anything a script touches that the new UI does not (yet) implement throws a clear
`"<api> is not implemented yet"` error rather than failing silently — so gaps surface during
migration instead of in production.

---

## 3. Reference architecture (end-to-end flow)

```
┌─────────────────────────── Backend: com.etendoerp.metadata ──────────────────────────┐
│  GET /meta/process/{processId}                                                         │
│    MetadataFilter ─► ServiceFactory ─► ProcessMetadataService                          │
│      ProcessDefinitionBuilder.toJSON()                                                  │
│        DataToJsonConverter  (generic: every entity property ─► JSON key)               │
│        + key normalization  (eTMETAOnload ─► etmetaOnload, …)                          │
│  ⇒ JSON: process metadata + parameters[], each carrying its etmeta* hook strings       │
└────────────────────────────────────────────────────────────────────────────────────┘
                                        │  (HTTP, via the client's /api proxy)
                                        ▼
┌──────────────────────────────── Client: packages/MainUI ──────────────────────────────┐
│  ProcessDefinitionModal                                                                │
│    builds one shared scriptHookContext = { Metadata, ...processScriptContext,          │
│                                            ...moduleScope }                             │
│    compileStringFunction(code, context)  ── new Function(...keys, "return " + code)     │
│    executeStringFunction(code, context, ...args)  ── compile then call with positional │
│      args                                                                              │
│                                                                                        │
│  Hosts that render script-driven UI (subscribe to React-free singleton stores):       │
│    ProcessDialogHost (confirm/warn/say)   ProcessMessageBar (in-dialog banner)         │
│    ProcessStackHost  (nested process modals, mounted in the root layout)               │
└────────────────────────────────────────────────────────────────────────────────────┘
```

**Substrate files (client):**

- `packages/MainUI/utils/functions.ts` — `compileStringFunction` / `executeStringFunction`.
- `packages/MainUI/utils/processes/definition/utils.ts` — `buildProcessScriptContext` (HTTP helpers +
  `OB` shim + dialog helpers + message bar).
- `packages/MainUI/utils/ob/` — `createOBShim` and one file per `OB.*` namespace.
- `packages/MainUI/utils/processes/definition/scriptProxies.ts` — the `view` / `form` / `item` / `grid`
  proxies.
- `packages/MainUI/components/ProcessModal/ProcessDefinitionModal.tsx` — compiles and runs `onLoad` /
  `onRefresh`, evaluates module scope, mounts the dialog/message-bar hosts.
- `packages/MainUI/components/ProcessModal/hooks/useProcessExecution.ts` — runs `onProcess`.
- `packages/MainUI/components/ProcessModal/hooks/useParameterChangeHooks.ts` — runs `onChange`.

**Key principle — work is on the client.** The backend is a thin, generic pass-through; the metadata
module is essentially complete. Almost all migration capability lives in the client substrate above.

---

## 4. Backend metadata emission

### 4.1 The metadata columns

Seven custom columns carry the migration data. Four belong to the process entity, two to the parameter
entity, and one is a rendering flag:

| DB column | Entity | JSON key | Role |
|---|---|---|---|
| `EM_Etmeta_Onload` | `OBUIAPP_Process` | `etmetaOnload` | Process `onLoad` body |
| `EM_Etmeta_Onprocess` | `OBUIAPP_Process` | `etmetaOnprocess` | Process `onProcess` body |
| `EM_Etmeta_On_Refresh` | `OBUIAPP_Process` | `etmetaOnRefresh` | Process `onRefresh` body |
| `EM_Etmeta_Payscript_Logic` | `OBUIAPP_Process` | `etmetaPayscriptLogic` | Shared module scope / PayScript DSL |
| `EM_Etmeta_On_Parameter_Change` | `OBUIAPP_Parameter` | `etmetaOnParameterChange` | Parameter `onChange` body |
| `EM_Etmeta_On_Grid_Load` | `OBUIAPP_Parameter` | `etmetaOnGridLoad` | Grid parameter `onGridLoad` body |
| `EM_Etmeta_Custom_Component` | `OBUIAPP_Process` | `etmetaCustomComponent` | Custom-component rendering flag (Section 9) |

In the generated Java entities (`org.openbravo.client.application.Process` and
`...application.Parameter`) these are properties such as `etmetaOnprocess`, `etmetaOnRefresh`,
`etmetaPayscriptLogic`, `etmetaCustomComponent`, `etmetaOnParameterChange`, `etmetaOnGridLoad`, and the
legacy-cased `eTMETAOnload`.

### 4.2 Generic serialization (no per-process gating)

Process metadata is served by `GET /meta/process/{processId}`. The request is routed by
`com.etendoerp.metadata.http.MetadataFilter` → `com.etendoerp.metadata.service.ServiceFactory` →
`com.etendoerp.metadata.service.ProcessMetadataService`, which loads the `Process` entity and builds
the response with `com.etendoerp.metadata.builders.ProcessDefinitionBuilder`.

The builder serializes with `org.openbravo.service.json.DataToJsonConverter` in
`FULL_TRANSLATABLE` mode. The converter is **fully generic**: it iterates over every persisted property
of the Hibernate entity and emits each one as a JSON key using the property's own name. There is **no
special case keyed on a process id or name** anywhere in this path — the `etmeta*` columns ride the
same generic pass as any other column. The parameters array is built the same way via the parameter
builder, so every parameter carries `etmetaOnParameterChange` and `etmetaOnGridLoad`.

Consequence: making any process scriptable is **pure data entry**. No backend deployment is required to
enable a new process.

### 4.3 The one normalization: key rename

`DataToJsonConverter` emits keys from Java property names verbatim, so the legacy-cased property
`eTMETAOnload` would reach the client as `eTMETAOnload`. `ProcessDefinitionBuilder.toJSON()` performs a
single, unconditional post-processing rename so the client always reads a normalized camelCase key:

- `eTMETAOnload` → `etmetaOnload` (always).
- `eTMETACustomComponent` → `etmetaCustomComponent` (only if the legacy-cased key is present).

The other three process keys (`etmetaOnprocess`, `etmetaOnRefresh`, `etmetaPayscriptLogic`) and both
parameter keys are already correctly cased and pass through unchanged. The rename is **never gated on a
process id or name**; it applies uniformly.

### 4.4 Null-vs-absent contract

Every `etmeta*` key is **always present** in the JSON, with value `null` when the column is empty
(never omitted). The client relies on this stable shape: a missing hook is `null`, not an absent
property. Backend tests in `com.etendoerp.metadata.builders.ProcessDefinitionBuilderTest` and
`...ProcessDefinitionBuilderCustomComponentTest` lock the rename and the always-present contract.

---

## 5. The JS-bearing fields (utility of each)

Each field below holds a string compiled into a function (Section 6). The signatures use the canonical
**`view`** argument described in Section 7.

### 5.1 `em_etmeta_onload` — process `onLoad`

- **JS key:** `etmetaOnload` · **Entity:** process.
- **Signature:** `async (process, view) => { … }` — `process` is the process-definition metadata;
  `view` is the canonical view proxy.
- **Fires:** once per dialog open, before the parameter form is interactive.
- **Gating:** runs only when there is at least one onLoad script *and* a tab context is present
  (`onLoadScripts.length > 0 && tab`). See the nested-modal nuance in Section 6.5.
- **Returns (optional):** a map applied to the dialog — recognized keys include `_dynamicParameters`,
  `_gridSelection`, `_filterExpressions`, and arbitrary `paramName: value` pairs used to seed fields. A
  falsy return is a no-op.
- **Purpose:** seed/compute default values, hide or require fields, pre-select grid rows, gate opening
  behind a `confirm`, or (with `etmetaCustomComponent`) return a schema for a custom UI.

### 5.2 `em_etmeta_onprocess` — process `onProcess`

- **JS key:** `etmetaOnprocess` · **Entity:** process.
- **Signature:** `async (process, view) => { … }`.
- **Fires:** when the user presses the execute button.
- **Gating:** early-returns if the body is empty or there is no tab context (`!etmetaOnprocess || !tab`).
- **Returns (optional):** a result object such as `{ success, msgText, msgType, linkTabId, … }` and/or
  response actions dispatched through the action pipeline (Section 8.9).
- **Purpose:** client-side validation before submit, calling the backend (via `view.executeProcess()`
  or `callAction`), and post-processing the response.

#### 5.2.1 `view.executeProcess()` — the `actionHandlerCall()` equivalent

In Classic, a `clientsidevalidation` (`onProcess`) function receives two callbacks,
`actionHandlerCall` and `clientSideValidationFail`, and decides which to run
(`ob-parameter-window-view.js` `doProcess`). `actionHandlerCall()` submits the **standard execution
payload** — `getUnderLyingRecordContext()` (the launching record's full context: `inpadOrgId`,
`inp<col>` session inputs, the bare primary key, …) plus `_params` (the process form values) — to the
process's configured Java class. **The Classic script never builds that payload; the framework does.**

The new UI reproduces this with `await view.executeProcess(actionValue?)`:

- It builds the same standard payload through `buildProcessPayload(record, tab, …)` (top-level record
  context, including the bare PK via `systemContext[keyColumnName] = record.id`) + `_params` (the
  current form values), and POSTs it to the process's configured `javaClassName`.
- It dispatches any server `responseActions` registry-first (Section 8.9) and resolves with the parsed
  server response, e.g. `{ message: { severity, text } }`.
- It is side-effect-light: it does **not** show a toast or close the modal. The migrated `onProcess`
  returns the response (commonly `return response && response.message`) and the standard `onProcess`
  return flow surfaces the message exactly once.

Migration mapping — a Classic `onProcess` that does `actionHandlerCall()` on the valid branch becomes:

```js
async (process, view) => {
  // …client-side validation…
  if (invalid) {
    view.messageBar.setMessage(isc.OBMessageBar.TYPE_ERROR, null, text);
    return { severity: 'error', text };   // = clientSideValidationFail()
  }
  const response = await view.executeProcess();   // = actionHandlerCall()
  return response && response.message;
};
```

Prefer `view.executeProcess()` over hand-building a payload for `callAction(<class>, …)`: it avoids a
hardcoded handler name, guarantees the legacy context keys the handler reads, and matches Classic
exactly. Reach for `callAction` directly only when the script must call a **different** handler than the
process's own Java class.

#### 5.2.2 `onProcess` on Pick&Execute / Window-Reference processes — a pre-submit validation hook

For a process whose `uipattern` is `OBUIAPP_PickAndExecute` **or** which has a Window Reference grid
parameter (`hasWindowReference === true`), the Done button does **not** run the standard `onProcess`
execution path: the platform posts the grid selection directly to the Java handler
(`handleWindowReferenceExecute` in `useProcessExecution.ts`). For these processes the migrated
`em_etmeta_onprocess` runs as a **pre-submit validation hook** — it is evaluated *before* the platform
submits, and is the faithful equivalent of the Classic `clientSideValidationFail()` guards:

```js
async (process, view) => {
  // …client-side validation reading the grids via view.theForm.getItem('<grid>').canvas.viewGrid…
  if (invalid) {
    view.messageBar.setMessage(isc.OBMessageBar.TYPE_ERROR, null, text);
    return { severity: 'error', text };   // aborts the submit
  }
  // return undefined → the platform proceeds to post to the Java handler
};
```

Rules for this case (`runPreSubmitValidation` + `resolvePreSubmitOutcome`,
`packages/MainUI/components/ProcessModal/utils/preSubmitOutcome.ts`):

- return `{ severity: 'error', text }` (or any `error` severity) to **abort** the submit and show the text
  once, in the message bar (as Classic; no second "Process Error" banner);
  an error **without text** aborts **silently** (Classic `clientSideValidationFail()` with no message,
  e.g. a declined `confirm`);
- return `undefined` (or anything that is not an error) to let the platform **proceed** with the submit;
- calling `view.executeProcess()` is Classic `actionHandlerCall()`: it posts the very same Done payload,
  and **that** response is handled as any execution (message, close, parent refresh, `retryExecution`). The
  platform does **not** post again, whatever the script returns. Before ETP-5877 this double-submitted.

(On non-Window-Reference processes, `onProcess` keeps its full Section 5.2.1 behavior.)

### 5.3 `em_etmeta_on_refresh` — process `onRefresh`

- **JS key:** `etmetaOnRefresh` · **Entity:** process.
- **Signature:** `(view) => { … }`.
- **Behavior:** compiled once and attached to the view as `view.onRefreshFunction`. Scripts call
  `view.onRefreshFunction(view)` to re-pull data; the nested-process stack auto-invokes it on the
  parent when a child closes (Section 8.3).
- **Purpose:** refresh grid/form data after an external change.

### 5.4 `em_etmeta_payscript_logic` — shared module scope / PayScript DSL

- **JS key:** `etmetaPayscriptLogic` · **Entity:** process.
- **Dual role, resolved by a classifier (Section 6.4):**
  - **JS module body** — declarations, constants, closure state, and helper functions, ending with
    `return { helperA, helperB, … };`. Evaluated once per dialog open; the returned helpers are spread
    into the context of *all five* hooks so they resolve by bare name.
  - **PayScript DSL** — a JSON-like configuration object registered with the PayScript engine
    (`packages/MainUI/payscript/engine/LogicEngine.ts`), loaded dynamically by the process UUID.
- **Purpose:** hold everything a Classic file declared at module level that the entry points share.

### 5.5 `em_etmeta_on_parameter_change` — parameter `onChange`

- **JS key:** `etmetaOnParameterChange` · **Entity:** parameter.
- **Signature:** `(item, view, form, grid) => { … }` — `item` is the changed field proxy; `grid` is
  `null` for scalar parameters.
- **Fires:** when the parameter's value is *committed* (Section 6.6 covers the diff + re-entrancy +
  debounce semantics).
- **Purpose:** react to a value change — recompute dependent fields, toggle required/disabled, refresh
  a value map, show a banner.

### 5.6 `em_etmeta_on_grid_load` — parameter `onGridLoad`

- **JS key:** `etmetaOnGridLoad` · **Entity:** parameter.
- **Signature:** `(grid, view, parameters) => { … }` (the Classic `function(grid)` form also works).
- **Fires:** each time the embedded grid parameter receives a **delivered datasource result** — i.e. once
  a real fetch has completed, then again whenever the row content changes (e.g. paging, refetch). It does
  **not** fire on the pre-fetch empty placeholder (initial render or the `skip` phase), so an **empty
  result set still fires it exactly once** with `grid.getData().getLength() === 0`. This is what lets a
  load-time `view.messageBar.setMessage(...)` "no records" banner appear (see Section 8.2): a hook that
  reacts to `recordCount === 0` runs on the genuine empty delivery rather than on a phantom early render.
- **Purpose:** post-process loaded rows — default selection, per-row components, derived columns — or react
  to an empty grid (e.g. show an info banner when no rows match).

### 5.7 `em_etmeta_custom_component` — rendering flag

- **JS key:** `etmetaCustomComponent` · **Entity:** process · **Type:** boolean.
- **No longer read (2026-12-09).** It selected the components the New UI used to carry. Process components now live
  in the JavaScript of their modules and are opened by the process code itself (`openComponent`); see Section 9 and
  [module-components.md](./module-components.md). The column stays until the pending decision on the
  `EM_ETMETA_*` fields.

---

## 6. Execution model

### 6.1 The bare-arrow-function contract

A column value is compiled by `compileStringFunction(code, context)`
(`packages/MainUI/utils/functions.ts`):

```ts
const factory = new Function(...Object.keys(context), `return ${code.trim()}`);
const fn = factory(...Object.values(context));
// fn must be a function, or a TypeError is thrown.
```

Therefore a column value **must be a bare arrow-function expression**, e.g.
`async (process, view) => { … }`. It must **not** be an IIFE (`(async () => { … })()`) or an object
literal — anything that does not evaluate to a function throws:
*"Script did not return a callable function … Ensure the script is a bare arrow-function expression,
not an IIFE or object literal."*

`executeStringFunction(code, context, ...args)` compiles then calls the function with positional
arguments and `await`s the result, so hooks may be `async`.

The keys of `context` become **in-scope identifiers inside the body** — this is how globals like `OB`,
`callAction`, and `messageBar` (Section 7) are injected. Parameter-level hooks are compiled through the
same primitive via `packages/MainUI/utils/processes/definition/compileParameterHook.ts`, which logs and
returns `null` on a compile error instead of throwing.

### 6.2 One shared context for all hooks

`ProcessDefinitionModal` builds a single `scriptHookContext`:

```
scriptHookContext = { Metadata, ...processScriptContext, ...moduleScope }
```

- `processScriptContext` comes from `buildProcessScriptContext` (HTTP helpers, the `OB` shim, dialog
  helpers, message bar — Section 7).
- `moduleScope` is the evaluated `etmetaPayscriptLogic` helper object (spread **last**, so helpers
  resolve by bare name).

This same object feeds all five hooks, so a helper declared in module scope is reachable from `onLoad`,
`onProcess`, `onRefresh`, `onChange`, and `onGridLoad` identically.

### 6.3 Where each hook is compiled and run

| Hook | Compiled/run in |
|---|---|
| `onLoad` | `ProcessDefinitionModal.tsx` (via `executeStringFunction`) |
| `onProcess` | `hooks/useProcessExecution.ts` |
| `onRefresh` | `processView.ts` (`compileOnRefreshFunction`), attached to `view` |
| `onChange` | `hooks/useParameterChangeHooks.ts` (one `form.watch` subscription) |
| `onGridLoad` | bound to the embedded grid's data-arrived effect (`WindowReferenceGrid.tsx`) |

### 6.4 Module-scope evaluation & the PayScript classifier

`etmetaPayscriptLogic` may be either a JS module body or a PayScript DSL object. The runtime decides
with `classifyPayscriptBody(body)` in
`packages/MainUI/utils/processes/definition/moduleScope.ts`, using two tiers:

1. **Explicit marker (wins):** a first significant line of `// @payscript` (or block form) forces DSL;
   `// @module-scope` forces module body.
2. **Structural fallback:** strip leading whitespace/comments and inspect the first significant
   character. `{`, `(`, or a leading `export` → **DSL**; anything else (`const`, `let`, `function`,
   `class`, `"use strict"`, …) → **module body**.

A module body is evaluated **once per dialog open** by `evaluateModuleScope(body, context)` via
`new Function(...keys, body)(...values)`; it must `return { … }`. A non-object/no-return result yields
an empty scope and a logged warning (it never throws). Re-evaluating per open means module-level state
does not leak across dialog sessions.

**Edge case:** a module body that *starts* with a parenthesized expression (e.g. a leading IIFE) is
misclassified as DSL by tier 2; add `// @module-scope` to disambiguate. This is rare — migrated bodies
start with declarations.

### 6.5 Lifecycle & the nested-modal tab gating

`onLoad` runs once per open (tracked by an identity ref); `onLoad` and `onProcess` are gated by
`shouldRunProcessLifecycleHooks` (`tab` present, or no `callerField`). The nested-process stack (Section 8.3)
renders its modals from a root-level host **outside** the tab context, so a nested modal runs in its
**owner's** tab and record (`ownerTab` / `ownerRecord`, the tab that launched the outermost process), as
Classic runs a nested process with the launcher's `buttonOwnerView`. Since ETP-5877 a nested modal therefore
has a `tab`, and **`onLoad`/`onProcess` run in it** like in Classic. Before, the nested modal had
`tab === undefined` and both hooks were skipped. Parameter `onChange` is bound to `form.watch` and always runs.

### 6.6 `onChange` firing semantics

Classic fires onChange on blur. The new form runs in `onChange` mode, but real commit timing comes from
each selector (numeric commits on blur; select/boolean/date/tabledir/list commit per discrete
selection; free text commits per keystroke). Four guards make this faithful and loop-free:

1. **Value diff** — fire only when the committed value actually changed.
2. **Re-entrancy guard** — a hook's own `item.setValue` does not recursively re-fire that parameter.
3. **Trailing ~250 ms debounce** — coalesces free-text keystroke bursts.
4. **Seeding guard** — `on_parameter_change` hooks **do not fire during the initial default/FIC seeding**
   (while the dialog is still loading defaults). Classic only fires onChange on a *user* change, never
   while the FIC seeds initial values; the new substrate now matches that. During seeding the watcher
   still **absorbs** values into its diff baseline, so the first genuine user change afterwards fires
   correctly. Internally the hook takes an `enabled` flag wired to `open && !loading && !initializationLoading`
   (the same steady-state signal the callout hooks use). This is essential for any process whose onChange
   handlers reset/cascade dependent fields — without it, seeding a default would run the reset handler at
   load and wipe the value ("value flashes then blanks"). Do load-time computation in `em_etmeta_onload`,
   not in `on_parameter_change`.

Net effect: discrete selectors fire once immediately, numeric on blur, text once typing settles,
seeding never triggers onChange, and script-driven value writes cannot cause infinite loops.

### 6.7 Load-time behavior guarantees

Beyond the seeding guard (§6.6), the substrate keeps the *open* of a process dialog faithful to Classic:

- **Grid `fetchData()` before mount is a safe no-op.** A process-level `onLoad` may call
  `view.theForm.getItem('<grid>').canvas.viewGrid.fetchData()` (or `invalidateCache()`) before the embedded
  grid has registered its live controller. The grid proxy treats these two methods as no-ops until the
  controller is live (the grid fetches on mount anyway; an explicit re-fetch after a later value change runs
  normally once live). It does **not** throw `not implemented yet` — so onLoad grid fetches never abort
  parameter loading. All other deferred grid methods still throw to flag an unported script.
- **Display-logic fields don't flash.** A parameter that carries display logic renders **hidden** until form
  values are available to evaluate it (previously it defaulted to visible, flashing server-driven fields
  like multicurrency `conversion_rate` / `converted_amount` on open). Fields with no display logic are
  always visible as before.
- **`onLoad` runs *after* the async default/FIC seed.** Classic applies all process defaults (and the FIC
  callout) synchronously *before* `onLoad`. The substrate now defers the `onLoad` hook until the
  process-defaults seed completes, so the migrated body sees a fully-seeded form/context. An imperative
  show/hide driven from `onLoad` (e.g. a `paymentMethodMulticurrency`-style handler that hides fields with
  **no** `displaylogic`, which therefore cannot be hidden declaratively) evaluates against real values and
  takes effect, instead of no-op-ing on an empty context. No script change is required — an existing
  `onLoad` simply runs at the right time.
- **No mandatory error on open.** Validation errors raised while defaults are still being seeded — and any
  raised by `onLoad` itself — are cleared once the post-seed `onLoad` completes (and once more after the
  seed settles for processes without an `onLoad`), so a mandatory field is not flagged before the user
  interacts. Normal onChange/submit validation is unaffected.
- **`setEditValue` on an editable grid column persists to the read/display store.** A script write
  `grid.setEditValue(rowIndex, col, value)` (e.g. the `order_invoice` / `credit_to_use` amount distribution
  and pre-selection seeding) is reflected synchronously into the same store that `grid.getEditValues` /
  `getEditedCell` and the cell display read — even when the write happens during the grid's initial
  phantom→real load (when the committed read store is briefly one render ahead of internal state) and even
  for a synchronous multi-row write burst (each write accumulates rather than clobbering the previous). So
  an immediate read-back of a just-written editable amount returns the written value, matching Classic's
  synchronous `setEditValues`. MRT create-rows (not yet committed) keep their `row.original`-only path.
- **A column validator sees the candidate (post-write) value.** A `grid.setColumnValidator('<col>', fn)`
  registered in `onGridLoad` is invoked with the value being written, not the cell's stale pre-write value:
  the substrate validates the candidate record (current row data overlaid with the pending change) and
  exposes it through `item.getValue()` and the validator's `value` / `record` arguments. Without this, a
  programmatic `grid.setEditValue` of a valid value was validated against the row's default — e.g. an
  `amount` validator rejecting `0` (zero-amount underpayment) would drop the legitimate write of the
  outstanding amount, leaving the cell at `0` permanently. On rejection the cell still reverts to its prior
  committed value. No script change is required; the validator body is unchanged.
- **Column validators run on interactive edits only, never on programmatic writes.** Mirroring classic
  SmartClient, a `grid.setColumnValidator('<col>', fn)` is consulted when the **user** edits the cell, but a
  **programmatic** `grid.setEditValue(...)` (distribution, seeding, cascades from `onGridLoad` / column
  `onChange`) is applied **without** running the validator. This prevents a script's own write from being
  rejected — and from raising the validator's user-facing message — on open: e.g. `distributeAmount` writing
  `amount = 0` to deselect a row must not trigger the zero-amount underpayment message. The validator still
  guards real user input (validating the candidate value, per the previous bullet). No script change is
  required.
- **`selectRecord` after a programmatic `setEditValue` keeps the written value.** The classic
  distribute/seed pattern writes a cell then selects the row in two back-to-back calls
  (`grid.setEditValue(i, 'amount', x); grid.selectRecord(i);`). The substrate captures the selection
  snapshot from the live read store, so the just-written value is carried into the selection and the
  internal selection-sync stays idempotent — it never pushes a stale pre-write value back over the cell.
  Without this, a distributed `amount = 2.07` was overwritten back to `0` on load. No script change is
  required.
- **`view.hookData` is always present, and its fields are also spread on the root.** Every hook's `view`
  carries the hook's plain data fields (`selectedRecords`, `recordIds`, `tabId`, …) both nested under
  `view.hookData` — the documented form — and flat on `view` itself, so `view.hookData.recordIds` and
  `view.recordIds` are the same value. A hook that supplies no data still gets `view.hookData === {}`, so
  reading through it yields `undefined` rather than throwing. `onProcess` exposes the **full**
  `selectedRecords`, not just `recordIds`: handlers ported from Classic read fields off the launching
  grid's selection (the SII senders send `selection[0].organization` as `orgid`), which
  `params.button.contextView.viewGrid.getSelectedRecords()` gave them.
- **A Manual (`uiPattern = 'M'`) process never renders its dictionary parameters.** Classic's
  `openProcess` runs the handler and returns *before* `buildProcess`, so a Manual process has no parameter
  window at all; any `OBUIAPP_Parameter` rows it carries are dead metadata. The substrate drops them at the
  seed (`initialProcessParameters`), so they cannot render as fields nor block the Execute button through
  the mandatory checks. Parameters injected at runtime by `onLoad` (`_dynamicParameters`) and forms opened
  with `openDynamicForm` are unaffected.
- **A returned `message` reaches the user with its own severity, title and text.** Classic showed all
  three (`view.view.messageBar.setMessage(TYPE_<severity>, title, text)`), so a hook returning
  `{ message: { msgType, msgTitle, msgText } }` — the shape produced by mapping a handler response — gets
  `msgType` routing the outcome (`success`/`warning` → toast, anything else → the in-modal banner),
  `msgTitle` as the heading and `msgText` as the body. The raw handler spelling
  (`{ message: { severity, title, text } }`) is read too, so a script may hand the response back
  untouched, and the field is looked up at the three usual nesting levels (root, `response`,
  `response.data`). When the response carries **no** message — or one with a severity but no words — the
  generic "Process completed successfully" / "Process Error" wording stands, exactly as before. No script
  change is required.
  - **An untyped handler message defaults to `error`, an untyped string message to `success`.**
    `resolveDefaultMsgType` fills the gap only when the message brings no `msgType` / `severity` of its
    own; a severity that *is* present always wins. The split follows what actually produces each shape:
    Etendo's framework always types its answer (`BaseProcessActionHandler` and `ResponseActionsBuilder`
    both `put("severity", …)`), so an **object-shaped** message that arrives untyped comes from the legacy
    module idiom that writes `severity` only on the success path — the whole SII family answers its
    validation and failure paths with `{ message: { title: <translated "Error" label>, text } }`, and
    Classic paints exactly those red (`OB.AEATSII.execute` ends its branch in `else → TYPE_ERROR`). A bare
    **string** message (`{ message: "…" }`) is not a handler answer but a script saying something, and
    keeps the success default, so a silent action never turns into a false error.
  - **The migrated script should still map the severity itself.** The default above is a safety net, not a
    substitute for the port: whenever the Classic source ends its severity branch in a plain `else`, port
    that `else` —
    `const toMessageType = (s) => (s === "success" || s === "warning" ? s : "error")`. That keeps the
    behaviour readable at the process level and independent of a platform default, and it is the only way
    to reproduce a Classic branch that maps some *other* value (e.g. an `info` treated as a warning).
    Recognising the error by its title is never an option: that title is the translated `AD_MESSAGE`
    `Error` label, so any such rule dies with the first language change.
- **An `openUrl` marked `erpHosted` lands on the Classic host with a live session.** Classic scripts build
  ERP URLs as `OB.Utilities.getLocationUrlWithoutFragment() + "web/<module>/…"`, which works there only
  because the classic UI is itself served from the ERP. A migrated hook instead returns the ERP-relative
  path with `erpHosted: true` (`{ type: "openUrl", url: "/web/com.etendoerp.openapi/?tag=X",
  erpHosted: true }`) and the substrate resolves the host, routing the tab through `/meta/legacy/redirect`
  so it arrives on the real Classic path **and** carries a Classic session cookie. Both matter: an ERP page
  that derives its own context path from `window.location` computes it correctly, and its authenticated
  requests succeed. Payloads without the flag — every external hand-off (OAuth consent, document pickers) —
  are opened exactly as before, never rewritten. Building the URL against the new UI's `/api/erp/` proxy
  does **not** work: that proxy requires a `Bearer` header a new tab cannot send.
- **An `openUrl` can refresh the launching tab when the opened window closes.** With `refreshOnClose: true` the
  platform watches the window it opened (every second, as Classic scripts poll `popup.closed`) and, once the user
  closes it, refreshes the tab the process was launched from — e.g. a bank authorization that changes the payment
  the user comes back to. `windowFeatures` sets the size and position of that window (the Classic `window.open`
  feature string). Nothing is watched when the browser blocked the window.
- **The direct-execute overlay yields to a message.** A `directExecute` process shows only a bare loading
  overlay, which has no message bar. As soon as a message exists — one a script raised, or the platform's
  own "popup blocked / Open link" banner — the full chrome renders so the message is visible and
  actionable. Without this, an `openUrl` whose popup was blocked left the user on a spinner that never
  resolved, with the only remaining way to reach the URL hidden behind it.
- **A script's `closeModal` always closes the dialog.** The modal refuses a **user-initiated** close (the
  X, the footer buttons, the backdrop) while a process is running, so a stray click cannot abandon an
  execution mid-flight. A close requested by the script itself — `openUrl`'s `closeModal: true` — is not
  that: it is the process reporting it is done, and it dispatches from *inside* the execution transition,
  where the pending guard would always refuse it. The two paths are now separate. Without this a
  `directExecute` + `openUrl` process handed off its URL and then left an un-dismissable spinner behind,
  because in direct-execute mode there is no chrome to close by hand either.
- **An HTTP helper's response is readable at both nesting levels.** `callAction`, `callDatasource` and
  `callServlet` return the parsed body nested under `data` **and** spread onto the wrapper, so
  `result.data.message` (the documented form) and `result.message` (the classic form —
  `OB.RemoteCallManager.call` handed the body to its callback as `data`, which is how ported scripts were
  written) resolve to the same value. `data` is written last, so it stays authoritative even for a body
  carrying its own `data` field, and every existing reader — `result.data.<field>`, `return await
  callAction(…)`, the `OB.RemoteCallManager` adapter — keeps behaving identically. This closes a silent
  failure mode: a script reading the wrong level found `undefined`, its error guard never fired, and the
  process reported success while the handler had actually refused. No script change is required.
- **A hand-off that cannot be served is never reported as success.** An `onProcess` returning
  `{ type: "openUrl" }` with no usable `url` — typically because the handler answered with an error the
  script did not inspect — now surfaces an error in the modal instead of falling through to the generic
  "Process completed successfully". A well-formed hand-off is unaffected.
- **Caveat — don't `focusInItem` a numeric parameter that is seeded programmatically on open.** The shared
  numeric input (`NumericSelector`) re-syncs its *displayed* value from the form value only while the field
  is **not** focused, and on blur it commits its displayed string back to the form. So if `onLoad` focuses a
  numeric field (e.g. `actual_payment`) while a later async seed/distribution sets that field's value
  programmatically, the field keeps showing its pre-seed value (`0`) until it loses focus — and the blur then
  commits that stale `0`, clobbering the seeded value and any field computed from it (e.g. the Add Payment
  "There is a difference of"). The form value itself is correct; only the focused display is stale. Migrate
  the focus to a **text** field instead (Add Payment `onLoad` focuses `reference_no`, not `actual_payment`),
  so the substrate renders the already-correct numeric value and no blur-commit occurs.

---

## 7. Execution context: globals and proxies

### 7.1 Injected globals

`buildProcessScriptContext` (`packages/MainUI/utils/processes/definition/utils.ts`) provides these
identifiers inside every hook body (alongside `Metadata` and any module-scope helpers):

| Global | What it is |
|---|---|
| `Metadata` | Kernel/metadata client. |
| `callAction(handler, payload, options?)` | POST to the kernel action handler; returns `Promise<{ data }>`. |
| `callDatasource(entity, payload?, options?)` | POST to a datasource; returns `Promise<{ data }>`. |
| `callServlet(path, payload?, options?)` | POST/GET to an arbitrary servlet. |
| `OB` | The `OB.*` shim (Section 8.6). |
| `confirm` / `warn` / `say` | Promise-based modal dialogs (Section 8.1). |
| `isc` | Classic alias namespace: the dialogs `confirm`, `ask`, `warn`, `say`; `OBMessageBar`; the utilities `isA`, `addProperties`, `clone`, `shallowClone`; the processing prompt `showPrompt` / `clearPrompt` (Section 8.13). Any other member is SmartClient and is not offered. |
| `messageBar` | In-dialog banner handle (Section 8.2); also reachable as `view.messageBar`. |
| `BigDecimal` | Decimal arithmetic class mirroring the Classic global (Section 8.11). |
| module-scope helpers | Whatever `etmetaPayscriptLogic` returned (Section 6.4). |

All HTTP helpers attach auth headers (bearer token + CSRF) automatically. They are routed through the
client's `/api` proxy, which injects the CSRF token server-side.

### 7.2 The `view` proxy

`view` is the canonical object passed as the second positional argument to `onLoad`/`onProcess`/
`onChange` (and produced for `onRefresh`/`onGridLoad`). It is built by `createViewProxy` in
`packages/MainUI/utils/processes/definition/scriptProxies.ts` and mirrors SmartClient's
`OBStandardView`. It has two tiers:

- **Read-only environment — always present:** `view.theForm`, `view.messageBar`, `view.viewGrid`,
  `view.windowId`, `view.callerField`, `view.parentWindow`, `view.sourceView`, `view.activeView.tabId`,
  `view.getContextInfo()`, `view.getView(tabId?)`. `getContextInfo()` returns the launching record's fields
  (keyed by `inputName`, e.g. `inpbpCurrencyId`) overlaid with the current parameter values.
  - **The launching tab, as Classic.** `view.parentWindow.view`, `view.parentWindow.activeView`,
    `view.processOwnerView` and `view.sourceView` are the Classic view of the tab the process was launched from
    (`buildLaunchingView`): its metadata and `tabId`, `getContextInfo()` (the launching record's Classic context,
    below), `viewGrid.getSelectedRecords()` / `getSelectedRecord()` and `lastRecordSelected` (its selection),
    `messageBar.setMessage(type, title, text)` (a window message), `refresh()` / `viewGrid.refreshGrid()` /
    `viewForm.refresh()` (reload its grid and form) and `parentView` (its context; `refresh()` reloads the tabs
    above it). `view.parentWindow.view.standardWindow.openProcess(...)` opens a nested process and
    `view.parentWindow.windowId` is the launching window. `view.parentWindow.views[0].getParentRecord()` is the
    record the process was opened from when exactly one is selected (else `null`), as the Classic Pick and Execute
    view returns its parent record (Modify Payment Plan, Doubtful Debt). Without a launching tab (plain tests) they
    alias the process view's context accessors.
  `view.sourceView` is the launching tab: it keeps every property of the tab metadata and adds the
  Classic `view.sourceView.getContextInfo()`, built from the launching record by `buildSourceView`
  (`packages/MainUI/utils/processes/definition/sourceView.ts`). Unlike `view.getContextInfo()` it carries
  no parameter values, only the record values by `inputName` plus the tab's standard properties
  (`inpTabId`, `inpwindowId`, `inpTableId`, `inpKeyName`, `keyColumnName`) and the key column under its
  DB column name (e.g. `Fin_Financial_Account_ID`), as Classic `OBStandardView.getContextInfo()` does.
  Like Classic it leaves out the display data of the record (`_identifier`, `*$_identifier`, `*$_entries`, `$ref`):
  scripts send this context in the request URL (Match Statement's `MatchStatementOnLoadActionHandler`), and with
  that data it went over the server's header size limit ("Request header is too large", 400), so the matching
  algorithm never ran. It also carries the **auxiliary inputs** the tab computed for the record (Classic adds the
  view form's `auxInputs` by name, e.g. `ReturnLocator`, which RM Receipt's selection function reads), taken from the
  tab context of the form or from the selection context of the grid row.
- **Action methods — live only when a controller is injected by the modal:** `view.refresh()`,
  `view.handleReadOnlyLogic()`, `view.handleButtonsStatus()`, `view.fireOnPause()`,
  `view.selectAllRecords()`, `view.getSelection()`, `view.openProcess(params)`,
  `view.standardWindow.openProcess(params)`, plus footer chrome (`view.popupButtons.members`,
  `view.cancelButton`, `view.parentElement…closeButton`) and the execute button
  (`view.okButton.isEnabled()` / `view.okButton.enable()`). Without the controller these are deferred and
  throw `"<api> is not implemented yet"`.
  - **Footer button action override (`button.action = fn`).** Each handle in
    `view.popupButtons.members` is a `FooterButtonHandle` exposing `_buttonValue`, `title`, `hide()`,
    `show()`, `setDisabled(bool)`, **and an assignable `action`**. Assigning a function —
    `button.action = function () { … }`, the Classic SmartClient idiom — makes pressing that footer
    Button-List button run the closure **instead of** the standard Pick&Execute submit (which always posts
    `_buttonValue` to the process's own Java handler). Use it when a Classic `onLoad` reassigns a specific
    footer button to a different client call (e.g. routing an "Unmatch Selected" button to its own action
    handler). Leaving `action` unset keeps the standard submit, so this is purely additive. The closure
    runs at click time, so it reads live state — e.g. `grid.getSelectedRecords()` returns the selection as
    of the press, not as of `onLoad`. To redirect by button *value*, guard inside the closure on the
    handle's `_buttonValue`. (To merely block/allow a submit without redirecting, use the `onProcess`
    pre-submit hook instead — Section 5.2.2.)
  - **`view.okButton`.** `isEnabled()` reads the live enabled state of the execute/OK button; `enable()`
    force-enables it. The button already enables itself reactively once mandatory parameters have values,
    so `enable()` exists for parity with Classic (e.g. `ProcessOrders.onLoad`) and overrides **only** the
    "mandatory empty" reason — it does not bypass `isPending` / submit-in-progress / final-success states.
- **onLoad data fields.** An `onLoad` script also reads the launch context directly off `view`:
  `view.selectedRecords` (the launching grid's selection), `view.tabId`, `view.tableId`,
  `view.parentRecord`. The Classic `view.parentWindow.view.viewGrid.getSelectedRecords()` /
  `view.processOwnerView.tabId` reach the same data.
- **Classic dialog chrome.** `view.parentElement.parentElement.closeClick()` closes the dialog without running
  the process (Validate Costing Rule on a declined confirm), and `view.popupButtons.members[0].members` lists the
  footer buttons as Classic nests them (the New UI list is flat, so `popupButtons.members` lists them too).
- **Server execution — live only in the `onProcess` path:** `await view.executeProcess(actionValue?)`.
  This is the new-UI reproduction of Classic's `actionHandlerCall()` (see Section 5.2.1). It is deferred
  (throws `"view.executeProcess is not implemented yet"`) in the other hooks, where pressing the execute
  button is not what triggered them.

This deferral is intentional: read-only data is always safe, and any unported action surfaces loudly.

### 7.3 `form`, `item`, and `grid` proxies

- **Form** (`view.theForm`): `getItem(name)`, `getValue(name)`, `getValues()`/`values`,
  `getField(nameOrIndex)`/`getFields()`, `hideItem(name)`, `addField(field)`/`removeField(target)`, `focusInItem(name)`,
  `redraw()`/`markForRedraw()`. Mutations delegate to the modal's `FieldController` and reuse the
  existing reactive mechanisms (e.g. `setRequired` → the parameter's `mandatory`, `show`/`hide` → the
  script-logic field store, where the script wins).
  - **`getValues()` / `values` carry the column names, as Classic.** Each value is keyed by the form key and also
    by the parameter's column name (`dBColumnName`), as a Classic parameter form keys its values; when a column
    name equals another parameter's form key, the column name wins. `form.getValue(name)` reads one field like
    `form.getItem(name).getValue()`.
- **Item** (`form.getItem(name)`): `getValue()`/`setValue(v)`, `getElementValue()`, `setValueFromRecord(record)`,
  `setValueProgrammatically(v)`, `getFirstOptionValue()`, `setRequired(bool)`/`setDisabled(bool)`,
  `setTitle(title)`/`title`, `show()`/`hide()`/`isVisible()`, `setValueMap(map)`/`getValueMap()`/`valueMap`,
  `clearValue()`, `name`, `paramId`, and `canvas.viewGrid` for grid parameters. Items resolve by `name`,
  `dBColumnName`, or the parameter map key, so
  `getItem('Column1')` and `getItem('<Display Name>')` both work — and `setValueMap` / `getValueMap` /
  `setRequired` update the parameter under its real map key regardless of which form you address it by.
  - **`item.name` is the column name, as Classic.** It is the parameter's `dBColumnName` (e.g. `depositamt`), the
    name Classic gives the form items, so a Classic comparison such as `item.name === 'depositamt'` works and does
    not change with the user's language. (It used to be the translated display name.)
  - **The item is the same object in every hook of the modal.** A property a script assigns to an item
    (`item._loaded = true`) is kept for that parameter in the modal's script scope and read back from any later
    `getItem` of the same parameter, in any hook, as Classic keeps one item object. The scope is emptied when the
    modal opens.
  - **`item.title` and `item.valueMap` are properties, as Classic.** Reading `title` returns the last title a
    script set in this modal, or the parameter label; assigning it retitles the field like `setTitle`. Reading
    `valueMap` returns the options as a Classic `{ id: label }` object; assigning it replaces the options like
    `setValueMap`, and assigning one key (`item.valueMap[id] = label`) changes that option's label or adds it.
  - **`item.getElementValue()`** returns the text the field shows: the label of a selector's value, or the value
    as text for any other field.
  - **`getValue()` is type-faithful to Classic.** For numeric parameters (Integer / Number / Quantity /
    Decimal references) it returns a **`number`**, mirroring SmartClient — so a migrated comparison like
    `a < b` is numeric, not lexicographic (`90 < 120`, never `"90" < "120"`). Empty/`null` values pass
    through unchanged. Non-numeric parameters return their raw value (usually a string). Do **not** wrap
    numeric reads in `Number(...)`; the platform already coerces.
  - **Setting a selector value + its label.** To set a reference/selector field to a value that is not in
    the loaded option list (e.g. a value resolved by an action handler), use
    `item.setValueFromRecord({ id, _identifier })`, or the Classic `item.valueMap[id] = label; item.setValue(id)`
    (in either order): `setValue` shows the label the selector's entries or the script's value map give the
    value. A bare `setValue(id)` of an id neither knows shows no label.
  - **Classic members of an item.** `item.visible` reads the visibility and, assigned, shows or hides the field;
    `item.textBoxStyle` is kept as a plain value (scripts append `Required` to it); `refreshDisplayValue()` does
    nothing (the label is always in sync); `resetValue()` restores the value the field had when the dialog opened;
    `setDateParameterValue(date)` writes a `Date` as the form keeps dates (`yyyy-MM-dd`); and, on a selector,
    `fetchData(callback)` asks it for its options again with the current form values and calls
    `callback(item, dsResponse, data, dsRequest)` (`dsResponse.totalRows` is how many there are; a field that is
    not a selector calls back with none).
  - **A multi selector's value is an array, as Classic.** `getValue()` returns the selected ids (`[]` when none);
    the form keeps them as a comma-separated text.
  - **Sections.** `form.getItem('<fieldGroupId>')` (a field group's id, when no parameter has that name) is the
    Classic section item: `show()` / `hide()` show or hide the section whatever its fields (without them, a section
    whose fields are all hidden is hidden), `expandSection()` / `collapseSection()` open or close it and
    `isVisible()` reads it. `form.focusInItem(item)` takes the item or its name.
  - **Selecting an existing option / reading the first option.** `item.setValueProgrammatically(value)`
    selects an option already present in the field's value map (sets value + label, like Classic's
    homonym); `item.getFirstOptionValue()` returns the `value` of the first option in the current value
    map (or `undefined` when there are none). Both are the new-UI equivalents used by the `processRecords`
    family (`ProcessOrders/Invoices/Shipment.onLoad`).
  - **`getValueMap()` returns a `ListOption[]` array** (`{ id, value, label }`) that can also be read as a
    Classic `{ id: label }` object: each option's `value` and `id` are non-enumerable keys holding its label, so
    the Classic lookup `getValueMap()[action]` works and `.find(...)`, iteration, spreading and JSON are
    unchanged. A key that would read an array index or member (`"0"`, `"length"`) is not added; for those use
    `getValueMap().find(o => o.value === action || o.id === action)`. `setValueMap(map)` still accepts either
    an array or a plain `{ id: label }` object and normalizes it.
  - **Runtime relabeling (`item.setTitle(title)` or `item.title = title`).** Replaces the field's label at
    runtime — the Classic `form.getItem(name).title = '<text>'` assignment works as it is (e.g. the
    `AddPaymentReloadLabelsActionHandler` callback retitling *Received From* / *Deposit To* per the
    selected document type). Live only when a `FieldController` is injected; the override is held in the
    modal's label store (reset on close) and merged over the static parameter label, so leaving it unset
    keeps the metadata label — purely additive.
  - **Reading visibility (`item.isVisible()`).** Returns the parameter's **current visibility as a strict
    boolean** — the Classic `view.theForm.getItem(name).isVisible()`. It reflects the *same* display state
    the rendered field uses (shared `isParameterDisplayed` helper): the explicit display override
    (`item.show()/hide()`, callout, defaults) wins, otherwise the parameter's `displayLogic` is evaluated
    against the current form values. Live only when a `FieldController` is injected (the onProcess /
    onLoad / onChange hooks all inject one). Use it to gate flags sent to a Java handler — e.g. Add
    Payment's `generatesCredit: overpaymentField.isVisible() && overpaymentAction === 'CR'`.
    - **Why a *strict boolean* matters: `undefined` silently drops from `callAction` payloads.** The
      `callAction` / `OB.RemoteCallManager.call` body is serialized with `JSON.stringify`, and
      `JSON.stringify` **omits keys whose value is `undefined`** (`{a:false,b:undefined}` → `{"a":false}`).
      A migrated expression that evaluates to `undefined` (e.g. `field.isVisible && field.isVisible() &&
      …` when `isVisible` is missing) therefore makes the whole key disappear from the request, and a Java
      handler doing `jsonData.getBoolean("<key>")` throws `JSONObject["<key>"] not found.`. Any flag a
      script forwards to the backend must be a real boolean — which is exactly why `isVisible()` always
      returns one. When you forward a computed flag, prefer coercing it (`Boolean(...)` / `=== true`).
- **Script-assigned properties are shared by the modal's views.** Each hook receives its own `view` object,
  but a property the script adds to it (one the view does not define, e.g. `view.unmatchButton` set in onLoad)
  is stored in a per-modal scope (`ViewData.scriptScope`, `withScriptScope` in `scriptProxies.ts`) and read
  back from any other view of the same modal: onLoad, onChange, onProcess, onGridLoad, row actions. This mirrors
  Classic, where every hook gets the same view object. The view's own properties (platform surface, hook data
  such as `_buttonValue`) stay per view, and enumeration, spreads and JSON only see them. The scope is emptied
  when the modal opens, and a nested modal has its own.
- **The form is shared too, and knows its view.** A property a script adds to `view.theForm` (e.g. Add
  Payment's `form._overpaymentOriginalValueMap`, set in onLoad and read on a later change) is kept for every
  hook of the modal, in a form scope tied to the view scope; it is emptied with it. `form.paramWindow` is the
  view, as Classic, so a helper that only receives the form can still call `view` methods (`fireOnPause`,
  `getContextInfo`).
- **Parameter ids and column names, as Classic.** `item.paramId` is the parameter's `OBUIAPP_Parameter_ID`
  (Classic `form.getField(name).paramId`): handlers such as `AddPaymentDisplayLogicActionHandler` and
  `AddPaymentReloadLabelsActionHandler` look parameters up by id and fail with a name. `view.getContextInfo()`
  also keys each parameter value by its `dBColumnName` (besides the form key), as a Classic parameter window
  does: a handler reading `context.difference` finds it.
- **Parameters with the same name.** The form keys each field by the parameter name, so two parameters
  sharing one (Add Payment's visible `difference` and hidden `expectedDifference`, both "There is a difference
  of") would share a field and its value. The modal keys the later one (by sequence) by its `dBColumnName` and
  keeps the shared name as its caption (`withUniqueParameterNames`, `uniqueParameterNames.ts`).
- **`onGridLoad` subscriptions are per execution.** `onGridLoad` runs again on every data delivery. The grid
  subscriptions it registers (`onDataArrived`, `onSelectionChanged`, `onRecordChange`, `onSelectionToggle`)
  replace the ones its previous execution registered (`runWithScopedSubscriptions`) instead of piling up.
  Subscriptions made from other hooks (e.g. onLoad) are kept.
- **The grid keeps script properties too.** A property a script assigns to a grid (`grid.refreshUnmatchVisibility
  = fn` in onGridLoad) is kept per grid parameter in the modal's script scope and read back from every later
  handle of that grid — the next onGridLoad, the selection function, a row action — as Classic keeps one grid
  object. The grid's own platform properties (`view`, `ID`, `parameterName`) stay per handle.
- **Grid values in the context:** the `onProcess` view's `getContextInfo()` also carries the grid
  parameters' values, `{ <gridParam>: { _selection, _allRows } }` (`ViewData.getGridValues`), as Classic
  `getContextInfo()` does.
- **Grid** (`view.theForm.getItem('<param>').canvas.viewGrid`, or the `grid` argument of `onGridLoad`):
  selection (`getSelectedRecords`, `getSelectedRecord`, `selectedIds`, `selectRecord`, `deselectRecord`,
  `selectSingleRecord`, `deselectAllRecords`, `userSelectAllRecords`), row access (`getRecord`, `getRecordIndex`,
  `getEditedRecord`), edit values (`setEditValue`, `getEditValues`, `getEditedCell`), data/lifecycle
  (`invalidateCache`, `refreshGrid`, `fetchData`, `getCriteria`, `setCriteria`, `addSelectedIDsToCriteria`,
  `getTotalRows`, `disable()` / `enable()`), **visibility (`show()` / `hide()`)**, per-row plugins
  (`setRowActions`/`setRecordComponent`), and chained lifecycle callbacks (`dataArrived`,
  `selectionChanged`). Methods backed by the grid controller are live only when a `GridController` is
  present; the read-only subset (selection/row reads) always works. `show()` / `hide()` are live when a
  `FieldController` is present (the modal injects one for both the `onGridLoad` grid arg and
  `canvas.viewGrid`); they toggle the grid **parameter's** visibility through the same field-display
  store as `item.show()/hide()` — see Section 8.5.
  - **Classic selection members.** `selectRecord` / `deselectRecord` take a row index or the record;
    `selectAllRecords()` / `getSelection()` are the Classic names of `userSelectAllRecords` / `getSelectedRecords`;
    `pneSelectedRecords` lists the selected records with the values edited in them; `parentElement.messageBar` is
    the dialog's message bar; and `grid.data.localData.find('id', x)` also takes the SmartClient form.
  - **Selection functions, as Classic.** A row a script selects or deselects (`selectRecord`, `deselectRecord`)
    notifies the selection function and the `onSelectionToggle` subscribers **inside that call**, as Classic fires
    `selectionChanged` inside `selectRecord`: a flag the script sets around the call (Add Payment's
    `preventDistributingOnSelectionChanged`) is still set when they run. The user's toggles are notified after the
    grid updates. Each toggle receives a third argument `{ bulk }`, `true` when several rows changed at once
    (select all, clear all), so a script can recompute once, as Classic scripts do from their
    `userSelectAllRecords` override.
  - **Every toggle of a run counts.** Each `selectRecord` / `deselectRecord` applies at once, as Classic: the next
    toggle of the same run starts from it, not from the selection the grid last rendered (every selection write
    goes through `applyRowSelection`, which keeps `rowSelectionRef` current). Before, only the last toggle of a run
    survived: Add Payment's distribution of the actual payment over several documents selected none of them, and
    Expected Payment did not follow.
  - **The record of the launching context arrives selected.** When the dialog opens from a record the grid lists
    (Add Payment from an invoice), that row is selected before `onGridLoad` and is in `getSelectedRecords()` when the
    rows settle, like a row the datasource marks `obSelected` (`selectContextRecord`). The script then seeds it, as
    Classic, instead of distributing a zero amount over the grid. The row is matched by the id of the launching
    record only (`findMatchingRecord`), never by document number: a payment and an invoice can share one, and a
    Payment In opening Add Details selected the invoice with its number instead of distributing its amount.
  - **A filter keeps the selection.** Rows selected and then left out by a column filter stay selected and are
    submitted. Classic also keeps them on screen (`addSelectedIDsToCriteria` adds them to every request); the New UI
    hides them until the filter is removed (difference, pending).
  - **A column that cannot be updated is only editable in a new record.** As Classic (`FormItem.isDisabled` with
    `updatable: false`), a selected row the grid loaded shows such a column as plain text
    (`isLoadedRowCellReadOnly`); the create row still edits it. Remittance's Select Payments, Match Statement and
    the Picking List grid have columns like these.
  - **One message bar.** An `onProcess` that shows a message while it runs (a "Processing" warning) and then
    returns an error leaves only the error, as Classic's single bar, where each message replaces the previous one.
  - **Writes and validators, as Classic.** A script's `setEditValue` writes the value without running the column's
    change function (Classic `setEditValue` never runs it); the `onRecordChange` subscribers are still notified. A
    value a column validator rejects is kept, its cell is marked as an error and Done stays disabled while a
    selected row has one; a later accepted value clears it. The validator receives a validator object (`{}`) as
    its second argument, where a script may leave its `errorMessage`.
  - **Filter editor.** `grid.filterEditor.getEditForm().getValues()` reads the column filters by field name,
    `setFilterEditorCriteria(values)` puts values in it and `filterByEditor()` applies them and requests the data
    (also when they did not change), as Classic (Add Payment filters its documents by payment method so).
  - **Holding the requests.** `grid.dataSource = null` holds the grid's requests until the script restores it
    (`grid.dataSource = grid.dataSourceOrig`); then the grid requests its data. Match Statement holds its grid so
    until the matching algorithm has run. A hold set before the grid exists (onLoad) waits in the grid's script
    scope.
  - **`grid.dataProperties.transformData = fn`.** Every delivery of rows goes through the script's function before
    the grid shows it, called as Classic calls it on the ResultSet: `fn(newData)` with `this.dataSource.view
    .viewGrid` the grid and `this.Super(...)` returning nothing. A row it marks `obSelected` arrives selected. Add
    Payment sorts its document lists and selects again the documents of a transaction type change so. Set it in
    onLoad, as Classic: a transform set before the grid exists waits in its script scope and applies from the first
    delivery, so every delivery is transformed alike (a transform set later would change, for instance, row ids
    between deliveries). `viewGrid` is the grid of the script scope, so the properties a script set on the grid
    from another hook (Add Payment's `changedTrxType`) are read there. Only the rows a request brings count as a
    delivery: the rows emptied while a request is in flight do not reach the transform, `dataArrived` or
    `onGridLoad`.
- **Deleting a script property** (`delete grid.flag`, `delete view.flag`) removes it from the modal's script scope,
  as on a Classic object.
  - **Row functions.** The tab's Classic new-row function (`AD_Tab.EM_OBUIAPP_NewFn`, `newFn(grid)`) gives the
    values of a row the user adds (without the `id` of a row it copies), and its remove function
    (`EM_OBUIAPP_Removefn`, `removeFn(grid, rowNum, record)`) may keep a row the user removes by returning
    `false`. A script may also assign `grid.removeRecordClick = function (rowNum, record) { … }`: it runs when the
    user removes a row, and `this.Super('removeRecordClick', rowNum, record)` removes it, as Classic. `grid.Super`
    runs the grid's own behavior of `removeRecordClick` and does nothing for other names.
  - **Classic grid reads and actions.** `getSelectedRecord()` is the first selected record (or `null`) and
    `selectedIds` the ids of the selection. `getEditedRecord(target)` takes a row index or a record, as Classic.
    `rowHasErrors(record)` tells whether a column validator rejected a cell of that row. `refreshGrid()` fetches the records again (like `invalidateCache`);
    `setCriteria(criteria)` replaces the grid's criteria and fetches again; `disable()` / `enable()` block the grid
    while a script works on it. `setAutoFitFieldWidths` / `autoFitFieldWidths` are accepted and do nothing (the
    New UI sizes its columns itself).
  - **`grid.data` reads like the SmartClient ResultSet.** `localData` / `allRows` are the loaded rows,
    `cachedRows` how many are loaded and `totalRows` the total; while more records remain to load, `totalRows` is
    one more than `cachedRows`, so the Classic test `cachedRows < totalRows` tells a partial load. `getLength()`
    returns the total, `get(index)` one loaded row, and `getRange(start, end)` the loaded rows of that range — a
    range past the loaded rows also asks the grid for its next page, as the ResultSet does. The rows of the next
    page are not returned (Classic returns a loading marker for them): they arrive later, and `onGridLoad` runs
    again on that delivery, which is where a script continues (Add Payment distributes an amount over several
    pages this way).
  - **Dictionary functions by Classic name.** The selection function of the grid tab, and the validator and
    change function of its columns, bind by their Classic names: see Section 8.5.

### 7.4 `callerField` and nested launches

`view.callerField` carries the field/button that launched the dialog: `{ id, name, columnId, record,
view }`. The `view` member points back to the **launcher's** view, so a nested process can reach its
parent's context as `view.callerField.view`. The launcher's view is stamped onto the nested launch
request and forwarded by `ProcessStackHost` to the nested `ProcessDefinitionModal`, which prefers the
forwarded `callerField` over the one derived from its own button. Top-level opens derive `callerField`
from the launching button.

---

## 8. Capabilities: what migrated JS can do, and how

Each capability below states the Classic surface, the new-UI contract, and the implementing files.
Anything not implemented throws a clear error rather than failing silently.

### 8.1 Modal dialogs — `confirm` / `warn` / `say` / `isc.ask`

- **Classic:** `isc.confirm(message, callback)` (and `warn`/`say`); the callback receives `true`/`false`.
- **New UI:** Promise-based helpers that also accept the Classic callback shape.
  `confirm(message)` → `Promise<boolean>`; `confirm(message, callback)` and
  `confirm(message, options, callback)` both work; `options.title` is honored. `warn`/`say` resolve to
  `void`. `ask` is an alias of `confirm`.
- **How:** a React-free singleton FIFO queue (`packages/MainUI/utils/processes/definition/dialogs.ts`)
  holds one request at a time; `ProcessDialogHost` (mounted inside the modal) renders it. Safe defaults:
  if no host is mounted, or the modal unmounts with a pending dialog, the promise resolves to `false`
  (never confirms a destructive branch). Messages are plain text; advanced toolbar buttons are not
  carried.

### 8.2 In-dialog message bar + severity constants

- **Classic:** `view.messageBar.setMessage(severity, title, text)` and `view.messageBar.hide()`, with
  `OB.MessageBar.TYPE_*` / `isc.OBMessageBar.TYPE_*` severities.
- **New UI signature:**
  ```ts
  view.messageBar.setMessage(
    severity: "info" | "success" | "warning" | "error",
    title: string | null,
    text: string,                                   // sanitized HTML (formatting tags only)
    actions?: Array<{ label: string; onClick: () => void }>
  ): void;
  view.messageBar.hide(): void;
  ```
- **Severity constants:** a single source of truth `MESSAGE_BAR_TYPES`
  (`{ TYPE_INFO: "info", TYPE_SUCCESS: "success", TYPE_WARNING: "warning", TYPE_ERROR: "error" }`) is
  exposed on both `OB.MessageBar.TYPE_*` and `isc.OBMessageBar.TYPE_*`. The values are the canonical
  severities and pass straight through severity normalization.
- **How:** a React-free singleton store
  (`packages/MainUI/utils/processes/definition/messageBarStore.ts`) consumed by `ProcessMessageBar` via
  `useSyncExternalStore`; mounted at the top of the modal body and cleared on each open. The same handle
  is injected both as the top-level `messageBar` global and as `view.messageBar`.
- **Sanitization:** `text` is sanitized by a single DOMPurify wrapper with a locked allowlist
  (formatting tags `b i em strong br span p ul ol li code`; `class` the only attribute; no `<a>`,
  `<script>`, inputs, `style`, or `on*` handlers). Clickable affordances must use the structured
  `actions` array (real React buttons whose `onClick` is a closure with access to `view`/`form`/`OB`),
  **not** Classic inline `<a href="#" onclick="…">` markup.
- **Setting a message from `onGridLoad` (load-time banners).** A message set from an `onGridLoad` body
  (e.g. an info banner when the grid loads zero rows) survives the modal's clear-on-open: the bar is
  cleared once when the modal opens, and `onGridLoad` fires later, on the first **delivered** datasource
  result (Section 5.6) — never on the pre-fetch empty placeholder. Because the firing is gated on a real
  fetch completing, an empty result set reaches the hook exactly once, so a `recordCount === 0` banner is
  set after the clear and stays visible. (The host `ProcessMessageBar` may mount/unmount during loading
  transitions; the store owns the message lifetime, so a message set before the host mounts is still shown
  when it does.)

### 8.3 Nested-process modal stack

- **Classic:** `standardWindow.openProcess({ callerField, paramWindow, processId, windowId,
  externalParams, windowTitle })`, layered on top of the current dialog; the parent's `onRefresh` fires
  when the child closes.
- **New UI:** `view.openProcess(params)` (and `view.standardWindow.openProcess`) pushes onto a
  React-free LIFO stack (`packages/MainUI/utils/processes/definition/processStack.ts`); the root-level
  `ProcessStackHost` (`packages/MainUI/components/ProcessModal/ProcessStackHost.tsx`) renders one
  `ProcessDefinitionModal` per entry (layered by MUI). The entry is built by `buildNestedLaunch`
  (`nestedLaunch.ts`). These methods are live only with a `ViewController`.
  - **Context:** the child runs in the launcher's tab and record (Section 6.5). Its defaults request, grid
    datasource (`buttonOwnerViewTabId`, the owner's `@Entity.property@` session keys) and submit carry that
    context, as Classic's `buttonOwnerView`. The host also provides the launcher's tab selection graph (`ownerGraph`,
    `SelectContext`), because it renders outside the window providers. The child reads the same selected records
    as the launcher, and the session keys (e.g. `@FIN_Financial_Account.id@`) resolve.
  - **`externalParams`:** added to the defaults context, sent as grid datasource request params
    (`applyExternalParams`) and added to the submit `_params`, as Classic does.
  - **`callerField`:** the script's own (e.g. `{ record: row, view }`, Classic `callerField: me`), or the
    launcher's (Section 7.4). Pass it explicitly when the child reads `view.callerField.record`.
  - **`callerContext`:** the launcher's values, added to the child's defaults context only (after
    `externalParams`), as Classic adds `callerField.view.getContextInfo()`. A selector's "+" sends the
    process values by `dBColumnName` ([process parameter selector](../../components/process-parameter-selector.md#selector-search-and-add-buttons)).
  - **`callerField.setValueFromRecord`:** when the child answers `setSelectorValueFromRecord`, its record
    (`{value, map}`) is written into the selector that launched it, as Classic `callerField.setValueFromRecord`.
    Without it the action only logs a warning.
  - **Response actions:** each open modal registers its action handlers on a stack
    (`actionDispatcherStore.ts`); the topmost receives the actions, and closing it gives the launcher its
    handlers back.
  - **Close:** only a **successful** execution refreshes the caller view
    (`callerField.view.onRefreshFunction(callerField.view)`, else the launcher's `onRefresh`), once. X /
    Cancel closes without refreshing, as Classic.
  - **Dialogs:** only the topmost modal renders the script dialog host (`isTopmostProcessModal`), so a
    child's `confirm` is drawn once.
  - **Message bar:** each modal shows only its own messages, as each Classic popup has its own bar. The bar
    store is a singleton, so a child sets the launcher's message aside when it opens (`isolateMessageBar`) and
    restores it when it closes, and only the topmost modal renders the bar. A child's error (e.g. "This
    transaction type must define either a Payment or a G/L Item") no longer shows in the launcher, nor stays
    there after the child closes.

### 8.4 Per-row grid plugin

- **Classic:** a custom row component via `isc.ClassFactory.defineClass` rendering inline icon-buttons
  per row.
- **New UI:** declarative `grid.setRowActions(renderer)` (alias `setRecordComponent`). The renderer
  receives `{ record, view, grid }` and returns `{ buttons: [{ icon, prompt, action: (ctx) => void }] }`
  or `null`. Icon presets: `search`, `add`, `clearRight`. Buttons render inside the column whose field
  declares a Classic `clientclass` component the new UI does not render by itself (not a link, not
  `OBLevelImg`; e.g. Match Statement's `APRMMatchStatGridButtonsComponent` on *Match*), as Classic does
  (`findRowActionsHostColumnId`); without such a column they render in the grid's leading "Actions"
  column. A click never toggles row selection; throwing renderers/actions are caught and logged. No
  arbitrary React from compiled strings.
- **`view` inside the grid hooks** (`onGridLoad`, row actions, per-column cell hooks) is built by
  `createGridScriptView` and exposes the process `onRefresh` hook as `view.onRefreshFunction`, like the
  onLoad view. So the Classic idiom `view.onRefreshFunction(view)` in a row-action callback refreshes the
  grid. Before ETP-5877 it was `undefined` there and the callback threw before doing anything else.

### 8.5 Embedded interactive grid

Covered by the grid proxy in Section 7.3. The same live grid handle is reached two ways — through
`view.theForm.getItem('<param>').canvas.viewGrid` and as the `onGridLoad` argument — and the controller
reuses the grid's own handlers, so a script acts exactly as a user would. Edit-value writes overlay
through the grid's change handler; `dataArrived`/`selectionChanged` are chained subscribers.

**Cell-edit, per-toggle and per-column hooks (register from `onGridLoad`).** Beyond `selectionChanged`
(which fires with the full selection array, `fn(selection)`), the grid handle exposes additional
**additive** subscription points. Register them from the grid's `onGridLoad` body:

| Grid method | Fires | Classic equivalent |
|---|---|---|
| `grid.onRecordChange((record, changes) => …)` | on every in-place cell edit | a field-level `realPaymentOnChange`-style recompute |
| `grid.onSelectionToggle((record, state) => …)` | once per row added/removed, with the toggled record + its new boolean | the Classic `selectionChanged(record, state)` per-toggle signature |
| `grid.setColumnOnChange('<col>', (item, view, form, grid) => …)` | when that column's cell changes; `item.getValue()` is the new value, `item.record` the row | `AD_FIELD.ONCHANGEFUNCTION` on a grid column |
| `grid.setColumnValidator('<col>', (item, validator, value, record) => boolean)` | on edit; return `false` to reject (the edited cell reverts) | `AD_FIELD.EM_OBUIAPP_VALIDATOR` on a grid column |
| `grid.fireOnPause(id, fn, ms)` | trailing-debounced run (per `id`) | the Classic `this.fireOnPause` reachable on the grid `this` |

Notes: `onSelectionToggle` is computed by diffing the previous vs current selection — it complements,
and does not replace, the full-array `selectionChanged` subscriber. A `setColumnOnChange` body may call
`grid.setEditValue(...)`; the platform guards against re-entrancy so a recompute that writes sibling
columns does not loop. There is **no** new DB column for the per-column hooks — they are registered at
runtime from the existing `onGridLoad` body. `grid.getEditedCell(...)` accepts either a row index or a
record, and either a column name (string) or a Classic field object. `grid.getFieldByColumnName(column)` returns
the grid field as Classic does: `name` is the record property and `title` the label, so
`grid.getEditedCell(row, grid.getFieldByColumnName('discountsAmt'))` reads the value even on an HQL table, whose
property (`discountsAmount`) differs from the column name. The grid of a form item
(`form.getItem('<param>').canvas.viewGrid`) has `view`, the view of its form, as the grid `onGridLoad` receives.

**The dictionary functions of the grid, by Classic name.** Classic binds three more functions of a grid
parameter from the Application Dictionary. The New UI binds them by the same names, to the functions a module file
defines ([module-scripts.md](./module-scripts.md)), and calls them with the Classic arguments — so a Classic
function moves unchanged and needs no `onGridLoad` registration:

| Dictionary field | Called | Classic arguments |
|---|---|---|
| Selection function of the grid tab (`AD_Tab.EM_OBUIAPP_Selection`) | on every row selected or deselected | `(grid, record, state)` |
| Validator of a column (`AD_Field.EM_OBUIAPP_Validator`) | on a user edit of the cell; `false` rejects the value | `(item, validator, value, record)` |
| Change function of a column (`AD_Field.OnChangeFunction`) | after an edit of the cell | `(item, view, form, grid)` |

- A function registered from the script's own code for a column (`grid.setColumnValidator`,
  `grid.setColumnOnChange`) **replaces** the dictionary one for that column, so existing `onGridLoad`
  registrations keep their behavior.
- The column change functions run in the `OB.OnChangeRegistry` chain (Section 8.6) of the grid: its registry id is
  the grid's `grid.ID` and each column is keyed `<grid parameter>$<column>`, as Classic. The dictionary function
  takes part as the `'default'` entry.
- A column function is found by the key of its field in the tab metadata as well as by its `hqlName`: the grid
  names its columns by that key, which differs from `hqlName` in an HQL-based table (`realpayment` vs
  `realPayment` in Select Invoices and Orders).
- The `item` of a column function is the Classic grid edit item: `item.columnName` is the DB column of the field
  (`received_in` for the `receivedIn` column), `item.name` the column of the grid and `item.rowNum` the index of
  the edited row. Read a cell by its DB column through the field, as Classic:
  `grid.getEditedCell(item.rowNum, grid.getFieldByColumnName('received_in'))`.
- A row the user is adding and has not confirmed yet is, for its column functions, the row after the delivered
  ones (`item.rowNum` is `grid.getData().getLength()`): `getEditedCell`, `getEditValues` and `setEditValue` read and
  write it there. It joins the grid's rows when the user confirms it.
- The rows the datasource delivers selected (`obSelected`) are already the grid's selection when `onGridLoad` and
  `dataArrived` run (`grid.getSelectedRecords()`), as Classic.
- A name binds only when a module file defines it: the field code path (`EM_ETMETA_*`) and the registrations from
  `onGridLoad` are unchanged.
- Do not also register the same behavior from `onGridLoad` (`grid.onSelectionToggle(...)`) when the dictionary
  names a function for it: both would run.

**A cell-edit hook sees the just-typed value.** When a `setColumnOnChange` (or `onRecordChange`) body
reads the grid back through `grid.getEditValues(index)` / `grid.getEditedCell(...)`, those reads reflect
the **in-flight** edit — the value the user just committed in that cell — not the previous one. (The
substrate refreshes the read store synchronously before firing the hook, matching Classic SmartClient,
which committed the cell value before invoking the change handler.) So a recompute like *Add Invoices*'
`amountChange` — which re-sums `settlementAmount` over the selected rows on every edit — is correct on
every keystroke-commit, with no stale-by-one lag. No script change is required.

**Amount columns keep the delivered values.** As Classic, the platform never zeroes the `amount` /
`paymentAmount` of a row: an unselected row keeps the value the datasource delivered, and a deselected row gets it
back with its other edits (Classic `discardEdits`). A payment grid's datasource delivers `0` for the unselected rows
and its selection script writes the paid amount; a grid whose `amount` is a value of the row (a read-only invoice
amount in *Add Invoices*, the line amount in *Service Order Line Relation*) shows it on every row. No script change is
required.

**Row-click selection registers in the canonical store.** A user can select a grid row either by ticking
its checkbox or by clicking the row body. Both paths now feed the same canonical selection store, so
`grid.getSelectedRecords()` returns every selected row and `grid.onSelectionToggle((record, state) => …)`
fires for it, regardless of how the row was selected. A migrated script that reads selection through
`grid.getSelectedRecords()` (e.g. *Add Invoices* summing `settlementAmount` over the picked invoices)
therefore sees the user's picks immediately — no script change is required.

**The grid fetch carries the owner tab (`buttonOwnerViewTabId`).** A Pick&Execute / Window-Reference
grid fetches its rows from a backend datasource, and several backend HQL transformers branch on
**which tab owns the process button** — they read a `buttonOwnerViewTabId` request parameter (the tabId
of the view the process was launched from, *not* the grid's own tab) to choose the right WHERE clause
(e.g. RFC vs RTV order lines). Classic sends it from `OBPickAndExecuteGrid.transformRequest`; the new UI
now mirrors this: `WindowReferenceGrid` adds `buttonOwnerViewTabId` to every P&E datasource fetch, set to
the launching tab's id (the `originTab` the process modal was opened from), only when such a tab exists —
the same conditional guard as Classic. Without it those transformers take the wrong branch and the grid
comes back **empty**. This is automatic and general to every defined process with a Window-Reference grid;
no script change is required.

**Grid visibility.** A Classic process can hide/show the whole grid widget
(`item.theForm.getField('<grid>').canvas.viewGrid.hide()` / `.show()`) — e.g. to keep a results grid
hidden until a search runs. The new UI supports this on the grid proxy as `viewGrid.hide()` /
`viewGrid.show()`. Because a grid is a **parameter** here (not a free-floating widget), these delegate
to the field-display store via the `FieldController` (`setDisplayed('<grid>', false/true)`) — the same
store behind `item.hide()/show()` — and the grid parameter's `WindowReferenceGrid` honors that flag
when it has no static `displayLogic` of its own. Equivalent and interchangeable:
`view.theForm.getItem('<grid>').canvas.viewGrid.hide()` and `view.theForm.getItem('<grid>').hide()`
both hide the grid parameter.

**Yes/No defaults and display logic.** A Yes/No (boolean, reference `20`) parameter with no
`defaultValue` is initialized to `false`, matching the Classic unchecked checkbox. This is what makes
static display logic such as `@SomeFlag@=false` evaluate correctly on open (an unset boolean would
otherwise stay `undefined`, and `undefined == 'N'` is false, wrongly hiding the field). Handled by
`seedBooleanParameterDefaults` (`utils/process/evaluateParameterDefaults.ts`) when the modal builds its
form defaults; no script action is needed.

### 8.6 The `OB.*` namespace shim

`createOBShim(deps)` (`packages/MainUI/utils/ob/obShim.ts`, one file per namespace) builds one shared,
React-free `OB` per modal:

| Namespace | Surface |
|---|---|
| `OB.PropertyStore` | `get(key, windowId?)`, `set(key, value)` (case-insensitive). |
| `OB.I18N` | `getLabel(labelId, paramsArray?)` with Classic `%n` positional substitution; unknown keys fall back to the key. |
| `OB.Format` | `defaultDecimalSymbol`, `defaultGroupingSymbol`, `defaultGroupingSize`, `defaultNumericMask`, derived from the active language. |
| `OB.Utilities.Number` | `JSToOBMasked(value, mask, …)` for standard `#,##0.00` masks. Accepts a `number` **or** a decimal-like value (a `BigDecimal`/`BigNumber`, via `toNumber()`); any other input is returned unchanged. |
| `OB.Utilities.Action` | `set(name, fn)`, `execute(name, params)`, `executeJSON(...)` (Section 8.9). |
| `OB.Utilities.generateRandomString(length)` | utility. |
| `OB.Utilities.encodeXMLEscape(text)` | escapes `&`, `<`, `>`, `"` and `'`, as Classic. |
| `OB.Utilities.getLocationUrlWithoutFragment()` | the Classic application URL (context path ending in `/`), to build ERP URLs as Classic scripts do; open them with an `openUrl` marked `erpHosted` (Section 6.7). |
| `OB.Application` | `contextUrl`: the Classic context URL (e.g. `https://host/etendo/`). |
| `OB.Styles` | style constants (`MessageBar`, module styles). |
| `OB.Constants` | the Classic constants: `FIELDSEPARATOR` (`"$"`) and `IDENTIFIER` (`"_identifier"`), used to build compound display-field keys (e.g. `'currency' + OB.Constants.FIELDSEPARATOR + OB.Constants.IDENTIFIER` → `'currency$_identifier'`), plus `ID`, `TITLE`, `WINTITLE`, `SUCCESS`, `ERROR`, the request parameter names (`WHERE_PARAMETER`, `ORDERBY_PARAMETER`, `SORTBY_PARAMETER`, `FILTER_PARAMETER`, `SQL_*`, `ORG_PARAMETER`, `CALCULATE_ORGS`, `IS_PICK_AND_EDIT`, `SELECTED_PROPERTIES`, `EXTRA_PROPERTIES`, `TEXT_MATCH_PARAMETER_OVERRIDE`, `OR_EXPRESSION`) and `DBL_CLICK_DELAY`, `TREE_DS_DEFAULT_FETCH_LIMIT`, with the Classic values. |
| `OB.OnChangeRegistry` | the Classic registry of change functions per parameter: `register(processId, '<column name>', fn, id?)`, `getEntries`, `hasOnChange`, `call`. It belongs to the dialog's `OB`, so a module file registers its functions when it runs (once per opening). The functions run after a change in ascending `fn.sort` (100 when not set) with `(item, view, form, grid)`; one returning `false` stops the rest; registering an `id` again replaces it. The dictionary change function takes part as `'default'` with sort 50, so a module runs before or after it, or replaces it. Grid columns are keyed `<grid parameter>$<column>` under the grid's `grid.ID` (Section 8.5). |
| `OB.NewUI` | `processes` / `parameters`: the functions registered by identifier ([module-scripts.md](./module-scripts.md)); `newUiSignature(fn)`: marks a function written with the New UI arguments, so it gets them even when bound by a Classic name. |
| `OB.MessageBar` | severity constants (Section 8.2). |
| `OB.RemoteCallManager` | `call(...)` callback↔Promise adapter (Section 8.7). |
| `OB.Datasource` | `create(config)` datasource façade (Section 8.8). |
| `OB.User` | Session user identity: `id` (= `AD_User_ID`), `name`, `userName` — mapped 1:1 from classic `OB.User`. Sourced from the already-loaded session user; empty strings when none is injected. Only `id` is read by any migrated process script today (`ETRX_GetToken.js`), so no other classic `OB.User.*` field (`clientId`, `roleId`, `csrfToken`, …) is exposed — add on measured need, not speculatively. |
| `OB.TestRegistry` | `register(...)` no-op; `registry` is always empty, so Classic code that skips its confirmations in tests (`isc.isA.emptyObject(OB.TestRegistry.registry)`) does not. |
| `OB.<Module>.<Process>` | module-namespace writes are tolerated, so a module body can self-register `OB.APRM.AddPayment = {…}`. |

### 8.7 `OB.RemoteCallManager.call` — callback↔Promise adapter

Classic scripts call a server action handler with a callback `(response, data, request)`. The shim
(`packages/MainUI/utils/ob/remoteCallManager.ts`) keeps that contract while internally awaiting
`callAction`: on resolve it invokes `callback({ status: 0 }, data, { clientContext })`; on a transport
or non-OK HTTP failure it invokes the error callback (or the callback) with `{ status: -1 }`. A
*business* error (HTTP 200 with `data.message.severity === "error"`) takes the success path so the
script inspects `data`. This adapter is preferred over rewriting every call site to `await`, because
`new Function`-compiled bodies cannot use top-level `await` cleanly and it enables near line-for-line
ports.

The arguments keep their Classic transport: `data` (2nd) is the POST body and `requestParams` (3rd)
travels as URL query parameters, which is where `BaseActionHandler` reads `parameters.get(...)`.
`encodeRequestParams` mirrors SmartClient `encodeParameter`: strings are sent as-is, any other value is
JSON-encoded (an object such as `context` arrives as JSON, a boolean as `"true"` / `"false"`), and
`null` / `undefined` values and the reserved `_action` key are skipped. An empty `requestParams` (`{}`,
the common case) leaves the kernel URL unchanged. Before ETP-5877 the 3rd argument was dropped, so a
handler reading it (e.g. `MatchStatementOnLoadActionHandler` and its `context` / `executeMatching`)
failed.

### 8.8 `OB.Datasource` access

`OB.Datasource.create(config)` (`packages/MainUI/utils/ob/datasource.ts`) returns
`{ fetchData(criteria, callback), setCacheData(records) }` backed by the api-client `datasource.get`
path (which injects CSRF server-side and builds the full flat request — a raw `callDatasource` proxy is
not used because the Classic datasource servlet rejects the thin request with `InvalidCSRFToken`). The
entity is resolved from the last path segment of the Classic `dataURL` (or an explicit `entity`/
`dataSource`). **Pagination is mandatory** — the server aborts unpaged fetches — so the façade supplies
a bounded default (`_startRow: 0`, `_endRow: 100`), overridable per datasource. `fetchData` keeps the
Classic `(response, data, request)` callback contract; `setCacheData` mirrors a client-only datasource.

### 8.9 Action-JSON dispatcher — `OB.Utilities.Action.executeJSON`

Server action handlers return a `responseActions` array. `OB.Utilities.Action.executeJSON(actions, …)`
iterates and dispatches each by its key. The pure parser/router lives in
`packages/MainUI/components/ProcessModal/utils/responseActionDispatcher.ts`; the active context is held
in a singleton store (`packages/MainUI/utils/processes/definition/actionDispatcherStore.ts`) that the
modal registers on mount and clears on unmount.
`executeJSON` is **registry-first**: an entry runs a function registered via `OB.Utilities.Action.set`
if present, else the built-in handler. As Classic, `executeJSON(actions, threadId, delay, processView)` hands a
registered action the view and thread of the call in its payload (`paramObj._processView`, `paramObj._threadId`),
and the `responseActions` a process execution answers with are run with the dialog's view: an action such as VAT
Regularization's `showVATGrid` reaches the form through `paramObj._processView`. Built-in action types map to
new-UI effects:

| Action type | New-UI effect |
|---|---|
| `showMsgInProcessView` | in-dialog message bar (Section 8.2) |
| `showMsgInView` | global toast |
| `openDirectTab` | navigate to the target tab |
| `refreshGrid` | targeted refetch of the launching tab's grid (data only — does not re-run `onLoad`) |
| `refreshGridParameter` | refresh the in-modal grid |
| `smartclientSay` | `say` dialog (Section 8.1) |
| `OBUIAPP_browseReport` / `OBUIAPP_downloadReport` | token-authenticated fetch → Blob → open/download |
| `setSelectorValueFromRecord` | best-effort no-op with warning unless launched from a selector |
| `custom` | invokes `paramObj.func` when it is a function (Classic string-eval form is dropped) |

Migrated scripts can call `executeJSON` directly (e.g. inside a `RemoteCallManager` callback); the
`onProcess` return path also dispatches returned actions, but **excludes** `message` and `openDirectTab`
to avoid double effects with the existing flow.

### 8.10 Shared module scope for `etmetaPayscriptLogic`

As described in Sections 5.4 and 6.4: a Classic file is one module mixing entry points with shared
helpers, constants, and closure state. The new UI evaluates the module body once per open and spreads
the returned helpers into every hook's context, so entry points call helpers by bare name; the body may
also self-register `OB.<Module>.<Process>` so namespaced calls keep working. There is no cross-process
global namespace — each process owns its module scope (see the cloning rule in Section 10.5).

### 8.11 Decimal arithmetic — the `BigDecimal` global

- **Classic:** a global `BigDecimal` (Openbravo's GWT/Java decimal port) used for money math that must
  keep the server's rounding/scale, e.g. `new BigDecimal(String(x))`, `BigDecimal.prototype.ZERO`,
  `.add`, `.subtract`, `.compareTo`, `.setScale(2)`.
- **New UI:** `BigDecimal` is injected as a top-level global (Section 7.1), so migrated scripts use it
  **verbatim** — never rewrite money math with `Number`/`parseFloat`, which drifts (`0.1 + 0.2`) and
  breaks parity with the server-side amount check. The class is an immutable wrapper over
  `bignumber.js` (`packages/MainUI/utils/ob/bigDecimal.ts`):

  ```js
  let total = BigDecimal.prototype.ZERO;                 // zero
  total = total.add(new BigDecimal(String(row.amount))); // immutable: returns a new instance
  const diff = total.subtract(other);
  total = total.setScale(2);                             // fix the scale → toString() shows "5.00"
  if (total.compareTo(expected) !== 0) { /* amounts differ */ }
  OB.Utilities.Number.JSToOBMasked(total, OB.Format.defaultNumericMask, …); // formats directly
  ```

  Supported surface: constructor (`string | number | BigDecimal`), `prototype.ZERO`, `prototype.ONE`,
  `prototype.ROUND_HALF_UP`, `add`, `subtract`, `multiply`, `divide(divisor, scale, roundingMode?)`,
  `compareTo` (`-1 | 0 | 1`), `signum()` (`-1 | 0 | 1`), `negate()`, `abs()`,
  `setScale(scale, roundingMode?)`, `toString()`, `toNumber()`. `multiply(other)` is exact (Java
  `BigDecimal.multiply` carries no scale/rounding; re-apply `setScale` afterwards), e.g.
  `unitPrice.multiply(qty).setScale(2, BigDecimal.prototype.ROUND_HALF_UP)`. `setScale(scale)` mirrors
  the Classic `BigDecimal.setScale(scale)`: it returns a **new** instance with a fixed decimal scale
  whose `toString()` renders exactly that many decimals (`"5"` → `"5.00"`); the optional second argument
  accepts the Classic `BigDecimal.prototype.ROUND_HALF_UP` rounding mode and defaults to it.
  `divide(divisor, scale, roundingMode?)` mirrors Java `BigDecimal.divide(divisor, scale, RoundingMode)`:
  the explicit scale + rounding (default `ROUND_HALF_UP`) keep the quotient deterministic even when the
  division does not terminate, e.g. `amount.divide(rate, precision, BigDecimal.prototype.ROUND_HALF_UP)`.
  `JSToOBMasked` accepts a `BigDecimal` directly (Section 8.6), so amounts format without a manual
  `.toNumber()`.

### 8.12 Action-time dynamic parameter form — `openDynamicForm`

- **Classic:** a backend response action returns field descriptors and the client builds a popup form
  at runtime (`isc.defineClass(..., isc.OBPopup)` + `isc.DynamicForm.create({ fields })` + `isc.OBFormButton`),
  collects the values, and POSTs them to a second handler.
- **New UI:** `openDynamicForm({ title?, fields })` opens a dialog hosting a parameter form built from
  the server field descriptors, reusing the standard parameter selectors (no SmartClient primitives). It
  returns a `Promise<CollectedValue[] | null>` — the collected values, or `null` when the user cancels.
  `fields` are `{ name, label?, inputType: 'TEXT' | 'CHECK' | 'LIST', defaultText?, defaultCheck?, refList?,
  defaultValue?, id? }` (`LIST` is a combo of `refList` `{ value, label }` options with `defaultValue`
  preselected; `name` is the form key, so use an id there and the text in `label`). It is injected as a
  top-level global (Section 7.1) and also exposed as `view.openDynamicForm(...)`. For a popup that is more than a
  list of fields, write a module component (Section 9).
- **Data-only custom response actions.** A backend `responseActions` entry with a custom key (e.g.
  `EAPM_Popup`) carrying field descriptors is dispatched **registry-first** through
  `OB.Utilities.Action.executeJSON` (Section 8.9). Register a builder for it from
  `em_etmeta_payscript_logic` (module scope), which opens the form and submits the result:

  ```js
  // @module-scope
  OB.Utilities.Action.set('EAPM_Popup', async function (actionData) {
    const collected = await openDynamicForm({ title: actionData.executionProcessName, fields: actionData.processParameters });
    if (!collected) return;                       // cancelled → no-op
    OB.RemoteCallManager.call('<SecondActionHandler>', { _params: actionData, processParameters: collected }, {},
      function (rpcResponse, data) {
        if (data && data.success) {
          OB.Utilities.Action.executeJSON([{ refreshGrid: {} }]);
          messageBar.setMessage('success', null, data.message);
        } else {
          messageBar.setMessage('error', null, (data && data.error) || 'Error');
        }
      });
  });
  ```

  Only `TEXT` / `CHECK` field types are rendered today (what the Classic popup emits); richer types are
  an additive extension. No change to the response-action dispatcher is required — an unregistered custom
  key is still dropped exactly as before.

### 8.13 `isc` utilities and the processing prompt

- **Utilities.** `isc.isA` (type checks such as `isc.isA.String(x)`, `isc.isA.Array(x)`, `isc.isA.Function(x)`),
  `isc.addProperties(target, ...sources)` (copies the properties of each source onto the target and returns it),
  `isc.clone(value)` (deep copy of arrays, plain objects and dates) and `isc.shallowClone(value)` (one level). They
  are plain JavaScript (`utils/processes/definition/iscUtilities.ts`), with the SmartClient behavior.
- **Processing prompt.** `isc.showPrompt(message)` shows the dialog's busy indicator with the message while a
  script waits for the server; `isc.clearPrompt()` hides it. A React-free store
  (`utils/processes/definition/promptStore.ts`) drawn by `ProcessDialogHost`; the indicator is announced to screen
  readers.
- **Classic data helpers.** `isc.OBRestDataSource.getDummyCriterion()` (and `DUMMY_CRITERION_NAME`) builds the
  dummy criterion Classic scripts add to force a grid to request again; the New UI grids always request again on
  `setCriteria`, so they drop it. `isc.OBTextItem.create(props)` returns the field descriptor `form.addField` takes.
- **Anything else under `isc` is SmartClient** (classes, `isc.OBPopup`, `isc.DynamicForm`, `isc.ClassFactory`…) and
  is not offered: it is `undefined`, so using it throws a `TypeError`. The migration lint reports it (see
  [module-scripts.md › Writing a module file](./module-scripts.md#writing-a-module-file)).

---

## 9. Custom UI: module components

A process whose UI is not a list of parameters (a barcode scanner, a provider chooser, a grid with its own logic)
renders a **module component**: a React function component written in the module's `newui/` JavaScript, as a
Classic module writes its own `isc.OBPopup`. The module registers it by name and the process code opens it:

```js
OB.NewUI.components.register('ACME_Scanner', function (props) {
  const { html, ui } = props.kit;
  return html`<${ui.Button} variant="filled" onClick=${() => props.onClose({ ok: true })}>OK</${ui.Button}>`;
});

OB.ACME.Process.scan = async function (params, view) {           // the Classic handler of a manual process
  const result = await openComponent('ACME_Scanner', { recordId: params.button.contextView.viewGrid.getSelectedRecords()[0].id });
  if (result && result.ok) params.button.contextView.refresh();
};
```

`openComponent(name, props)` (a script-scope global, also `OB.NewUI.openComponent`) resolves with the value the
component passes to `props.onClose`. The component receives `props.kit`: React and its hooks, `html` (JSX-like
templates without a build), the New UI building blocks (`kit.ui`), `callAction`, `OB`, `labels`, `notify` and
`openTab`. Styles, the kit reference and a complete example: [module-components.md](./module-components.md).

The New UI used to carry its own components for Validate Picking List, Create Packing, Create Packing Header and
GetMiddlewareToken, selected by `em_etmeta_custom_component` and a schema returned by `onLoad`. They moved to their
modules (2026-12-09) and that path was removed.

---

## 10. Migration playbook (human & agent)

This section is the operational guide for translating one Classic `.js` file into the metadata columns.

### 10.1 Step sequence

1. **Inventory the hook points.** Identify the file's `onLoad` / `onProcess` / `onRefresh` /
   per-parameter `onChange` / `onGridLoad` entry points, and the shared helpers/constants/state they
   call. (Cross-check the process's expected hook points in
   [`process-definition-js-testing.md`](./process-definition-js-testing.md).)
2. **Map each entry point to its column** (Section 5) and write it as a **bare arrow function** with the
   correct signature (Section 6.1). Do not wrap in an IIFE or return an object.
3. **Move shared code into `em_etmeta_payscript_logic`** as a module body ending in
   `return { …helpers… };` (Section 10.4). Reference helpers from hooks by bare name.
4. **Replace Classic APIs** using the equivalence table (Section 10.2). Most calls map 1:1.
5. **Rewrite inline-onclick links** in messages as structured `actions` entries (Section 8.2).
6. **Keep Classic callbacks or switch to `await`** — both are supported by the dialog and
   `RemoteCallManager`/`Datasource` adapters. Prefer keeping callbacks for line-for-line fidelity.
7. **Drop dead code** (Section 10.3) and **clone shared cluster code** where required (Section 10.5).
8. **Validate** (Section 10.6).

### 10.2 Classic → new equivalence table

The rows that change a hook's signature (`(process, view)`, `return await view.executeProcess()`, `return {
severity: 'error' }`) apply to the metadata columns and to functions registered by identifier. A function a module
file defines under its Classic name keeps the Classic signature and `this`
([module-scripts.md › Calling conventions](./module-scripts.md#calling-conventions)); every other row applies to
both.

| Classic | New UI |
|---|---|
| `function onLoad(view) { … }` | `em_etmeta_onload`: `async (process, view) => { … }` |
| `function onProcess(view) { … }` | `em_etmeta_onprocess`: `async (process, view) => { … }` |
| `onProcess(view, actionHandlerCall, …)` → `actionHandlerCall()` | `return await view.executeProcess()` (Section 5.2.1) — platform builds the standard payload + submits to the configured Java class |
| `onProcess(…, …, clientSideValidationFail)` → `clientSideValidationFail()` | `return { severity: 'error', text }` (aborts; modal stays open) |
| `clientsidevalidation` on a Pick&Execute / Window-Reference process | `em_etmeta_onprocess` as a **pre-submit hook** (Section 5.2.2): `return { severity: 'error', text }` to abort, `undefined` to proceed; do **not** call `view.executeProcess()` |
| Selection function of the grid tab (`AD_Tab.EM_OBUIAPP_Selection`), `fn(grid, record, state)` | identical in a module file: define it under its Classic name (Section 8.5). In the metadata columns: `grid.onSelectionToggle((record, state) => …)` registered from `onGridLoad` |
| `grid.selectionChanged = function(record, state) { … }` (per-toggle, assigned by a script) | `grid.onSelectionToggle((record, state) => …)` registered from `onGridLoad` (Section 8.5) |
| `button.action = function () { … }` (footer Button-List button, reassigned in `onLoad`) | `member.action = () => { … }` on a `view.popupButtons.members` handle (Section 7.2) — runs the closure instead of the standard submit; reads live state at click time |
| `this.fireOnPause(id, fn, ms)` (on the grid) | `grid.fireOnPause(id, fn, ms)` (Section 8.5) |
| `AD_FIELD.ONCHANGEFUNCTION` on a grid column | identical in a module file (Classic name, Section 8.5); in the metadata columns `grid.setColumnOnChange('<col>', (item, view, form, grid) => …)` from `onGridLoad` |
| `AD_FIELD.EM_OBUIAPP_VALIDATOR` on a grid column | identical in a module file (Classic name, Section 8.5); in the metadata columns `grid.setColumnValidator('<col>', (item, validator, value, record) => boolean)` from `onGridLoad` |
| `OB.OnChangeRegistry.register(processId, '<column>', fn, id)` | identical (Section 8.6) |
| `isc.isA.*` / `isc.addProperties` / `isc.clone` / `isc.showPrompt` / `isc.clearPrompt` | identical (Section 8.13) |
| `grid.data.getRange(start, end)` / `cachedRows < totalRows` on a partial grid | identical — a range past the loaded rows asks for the next page; continue in the next `onGridLoad` (Section 7.3) |
| `item.name === '<column name>'` | identical — `item.name` is the column name (Section 7.3) |
| `form.getValues().<column name>` / `form.getValue(name)` | identical (Section 7.3) |
| field-level cell `onchangefunction` recompute (e.g. `realPaymentOnChange`) | `grid.onRecordChange((record, changes) => …)` from `onGridLoad` (Section 8.5) |
| `grid.pneSelectedRecords[i].x = …` (staging edited amounts) | drop — the edit is already merged; recompute from `grid.getSelectedRecords()` + the `changes` arg |
| `unitPrice.multiply(qty)` / `.setScale(2, BigDecimal.prototype.ROUND_HALF_UP)` | identical — `multiply` is exact; `setScale` accepts the rounding mode (Section 8.11) |
| `view.parentWindow.activeView.getContextInfo(...)` (+ `.parentView` fallback) | identical — both alias the single context, which carries `inpTabId` (Section 7.2) |
| `grid.getEditedCell(record, fieldObject)` / `(rowIndex, fieldObject)` | identical — `getEditedCell` accepts a record or index, and a column name or field object |
| `grid.getEditedCell(row, grid.getFieldByColumnName('<column>'))` | identical — the field's `name` is the record property, also on HQL tables |
| `form.getItem('<param>').canvas.viewGrid.view.parentWindow…` | identical — the item's grid has the view of its form |
| backend custom popup action (`isc.DynamicForm` in `isc.OBPopup`) | register a builder via `OB.Utilities.Action.set('<key>', …)` calling `openDynamicForm({ fields })` (Section 8.12) |
| `function onRefresh(view) { … }` | `em_etmeta_on_refresh`: `(view) => { … }`; call via `view.onRefreshFunction(view)` |
| `onchangefunction(item, view, form, grid)` | `em_etmeta_on_parameter_change`: `(item, view, form, grid) => { … }` |
| `ongridloadfunction(grid, view, parameters)` | `em_etmeta_on_grid_load`: `(grid, view, parameters) => { … }` |
| `form.getItem('<numeric>').getValue()` → number | identical — numeric params return a `number` (Section 7.3); keep Classic comparisons (`a < b`) as-is, do not add `Number(...)` |
| `gl.valueMap[id] = label; gl.setValue(id)` | `gl.setValueFromRecord({ id, _identifier: label })` — sets value **and** display label (Section 7.3) |
| `form.getItem('<f>').title = '<text>'` (runtime relabel, e.g. `AddPaymentReloadLabelsActionHandler`) | identical, or `form.getItem('<f>').setTitle('<text>')` (Section 7.3) |
| `item.setValueProgrammatically(v)` | identical — selects an existing option (value + label), Section 7.3 |
| `item.getFirstOptionValue()` | identical — returns the first option `value` of the current value map |
| `var m = item.getValueMap(); m[action]` | identical — the `ListOption[]` array is also readable by key (Section 7.3); `item.valueMap[id] = label` works too |
| `view.okButton.isEnabled()` / `view.okButton.enable()` | identical — `enable()` force-enables, overriding only the "mandatory empty" reason (Section 7.2) |
| `view.parentWindow.view.viewGrid.getSelectedRecords()` (onLoad) | `view.selectedRecords` (onLoad `hookData`) |
| `view.processOwnerView.tabId` / `view.parentWindow.tabId` (onLoad) | `view.tabId` (onLoad `hookData`) |
| `documentStatuses.add(x)` (SmartClient Array) | `documentStatuses.push(x)` — plain JS arrays. The same holds for every SmartClient method on arrays and strings (`contains`, `addList`, `find('id', x)`…): see the list and the lint in [module-scripts.md › Writing a module file](./module-scripts.md#writing-a-module-file) |
| module-level helpers/state | `em_etmeta_payscript_logic` module body ending in `return { … }` |
| `isc.confirm(msg, cb)` / `isc.warn` / `isc.say` | `confirm(msg, cb)` / `warn` / `say` (or `await confirm(msg)`) |
| `view.parentWindow.view.getContextInfo()` | identical (also `view.getContextInfo()`) — parent record fields by `inputName` overlaid with the current parameter values |
| `view.messageBar.setMessage(OB.MessageBar.TYPE_X, t, html)` | same; `html` is sanitized; links → `actions` |
| `OB.I18N.getLabel(id, params)` | identical |
| `OB.PropertyStore.get/set` | identical |
| `OB.Format.*`, `OB.Utilities.Number.JSToOBMasked` | identical (`JSToOBMasked` also accepts a `BigDecimal`, Section 8.6) |
| `new BigDecimal(String(x))` / `.add` / `.subtract` / `.compareTo` / `.setScale(2)` / `.prototype.ZERO` | identical — injected global (Section 8.11); never rewrite money math with `Number` |
| `amount.divide(rate, scale, BigDecimal.prototype.ROUND_HALF_UP)` / `.signum()` / `.negate()` / `.abs()` / `.prototype.ONE` | identical — injected `BigDecimal` (Section 8.11) |
| `recalcDisplayLogicOrReadOnlyLogic` → `RemoteCallManager.call(DisplayLogicHandler, …, cb)` then in `cb` `form.getItem(p).setValue(v)` + `view.handleReadOnlyLogic()` | identical — call the handler, `setValue`/`setValueMap` the returned per-parameter values, then `view.handleReadOnlyLogic()` / `view.handleButtonsStatus()`; display/readonly logic re-evaluates reactively from the new values (no bespoke push-back API needed) |
| `OB.Constants.FIELDSEPARATOR` / `OB.Constants.IDENTIFIER` | identical — exposed by the `OB` shim (Section 8.6) |
| `OB.RemoteCallManager.call(handler, params, other, cb)` | identical (callback adapter over `callAction`) |
| `OB.Utilities.Action.set/execute/executeJSON` | identical |
| `OB.Datasource.create({...}).fetchData(cb)` | identical (mandatory pagination defaults applied) |
| `isc.OBRestDataSource.getDummyCriterion()` | unnecessary — `fetchData` always re-queries |
| `standardWindow.openProcess({...})` | `view.openProcess({...})` |
| `getField('<grid>').canvas.viewGrid.hide()` / `.show()` | `getItem('<grid>').canvas.viewGrid.hide()` / `.show()` (or `getItem('<grid>').hide()` / `.show()`) — toggles the grid parameter's visibility |
| per-row `isc.ClassFactory.defineClass` component | `grid.setRowActions(renderer)` returning `{ buttons }` |
| `OB.<Module>.<Process> = {}` namespace | tolerated; self-register inside the module body |

### 10.3 Dead-code rule

Migrate only the code reachable from the in-scope process's hooks. If a function/branch/helper is
unreachable from any hook of any in-scope process, leave it out. Confirm "unreachable" by a static
reference search across the Classic tree and the in-scope process bodies; when in doubt, migrate (be
conservative). The objective is 100% behavioral reproduction of in-scope processes, not a 1:1 port of
every legacy line.

### 10.4 Module-scope conventions

- End the body with `return { helperA, helperB, CONST_C, … };` to expose helpers by bare name.
- For namespaced access (`OB.APRM.AddPayment.updateTotal(...)`), self-register the namespace inside the
  body, exactly as the Classic file does — the shim tolerates `OB.<NS>` writes.
- Do not redeclare reserved context names (`OB`, `callAction`, `messageBar`, `confirm`, …) as helpers.
- If the body must begin with a parenthesized expression, prefix it with `// @module-scope` so the
  classifier treats it as a module body, not DSL (Section 6.4).

### 10.5 Per-process self-containment & cloning

There is no shared-loading mechanism across processes; each process owns its code:

- **Self-contained files** clone straight into their own `em_etmeta_*` columns.
- **The `processRecords` family** (Create Inverse Invoice/Order, Process Orders/Shipment/Invoices):
  clone the migrated body into each of the five process rows.
- **Namespace-sharing clusters** — ETFRA (4 files), OBFBPS (2 files), REM (2 files): produce one
  canonical merged body per cluster and replicate it into each member process's
  `em_etmeta_payscript_logic`. These clusters share *namespace objects*, not function calls, so once
  each process owns its scope the sharing pattern disappears.
- **Trade-off (accepted):** a future fix to cluster/family logic must be applied to each member row.

### 10.6 Out of scope

Processes whose only frontend code lives in minified `dist.js` bundles that turn out to be **React
Native** mobile-app code (various `ETAWIM_*` and `ETCRM_*` processes) are **out of scope** — they have
no Classic SmartClient JavaScript to migrate. They appear in `OBUIAPP_PROCESS` only because the mobile
module reuses the Defined-Process registration; their UI lives in a separate application stack.

### 10.7 Validation

- The compiled body must be a **bare arrow function** (Section 6.1) — verify it evaluates to a function.
- Exercise each migrated hook in the running dialog; confirm parity with Classic behavior.
- For a representative validation matrix and acceptance criteria, use
  [`process-definition-js-testing.md`](./process-definition-js-testing.md).

---

## 11. Legacy Add-Payment exception (RETIRED)

The platform is fully generic and metadata-driven. **Add Payment** was once the sole exception, supported
through four process-specific hardcodings in the UI. As of the substrate work that unblocked its migration
(see the process report `agents/reports/9BED7889E1034FE68BD85D5D16857320.md`), **all four hardcodings have
been retired** and Add Payment runs on the generic, metadata-driven path like every other process.

| # | Location | Former hardcoding | Now |
|---|---|---|---|
| 1 | `packages/MainUI/utils/processes/definition/constants.ts` | `ADD_PAYMENT_ORDER_PROCESS_ID` + its `PROCESS_DEFINITION_DATA` entry | **Removed.** Other entries (Copy-From-Order, etc.) are untouched. |
| 2 | `packages/MainUI/components/ProcessModal/hooks/useProcessPayload.ts` | `if (processId === ADD_PAYMENT_ORDER_PROCESS_ID)` bypassed parameter-name mapping | **Removed.** Add Payment uses the standard `getMappedFormValues` + `resolveDocAction` path. |
| 3 | `packages/MainUI/hooks/Toolbar/useToolbar.ts` | `SINGLE_RECORD_ONLY_PROCESSES` hardcoded `"EM_APRM_AddPayment"` | **Entry removed** (the generic guard remains, now empty, for any future backend-misconfigured `isMultiRecord` process). |
| 4 | `packages/MainUI/components/ProcessModal/callouts/processCallouts.ts` | `PROCESS_CALLOUTS` static registry whose only entry was Add Payment | **Registry emptied** + dead `@deprecated calculateAddPayment` removed. The generic PayScript-DSL fallback (`getPayScriptRules` → `genericPayScriptCallout`) is **kept** — it is shared (e.g. `GenericWarehouseProcess`, removed on 2026-12-09 when the component moved to its module). |

**Capabilities added to unblock the migration** (all additive, non-regressive — Sections 7.3 & 8.11):
`BigDecimal.divide`/`signum`/`negate`/`abs`/`prototype.ONE`; `item.setTitle(title)` (runtime relabeling).
The server-driven display/read-only-logic recalc (`recalcDisplayLogicOrReadOnlyLogic`) needed **no new
API** — it is reproduced with the existing `OB.RemoteCallManager.call` adapter, the live `item.setValue`/
`setValueMap`, and `view.handleReadOnlyLogic()`/`handleButtonsStatus()`, since display/readonly logic
re-evaluates reactively from the form values (Section 10.2).

**Note.** `packages/MainUI/payscript/rules/AddPaymentRulesClean.js` and
`packages/MainUI/payscript/examples/simpleExample.ts` are development/test fixtures only — imported by
tests and an unused example, never by the live modal path — so they carry no runtime coupling.

---

## 12. References

### 12.1 Companion document

- [`process-definition-js-testing.md`](./process-definition-js-testing.md) — the per-process inventory:
  which processes are in scope, the hook points each uses, and the QA acceptance criteria.

### 12.2 Source-file index

**Client (`client/packages/MainUI`)**

| Responsibility | File |
|---|---|
| Compile/execute string functions | `utils/functions.ts` |
| Parameter-hook compiler | `utils/processes/definition/compileParameterHook.ts` |
| Script context (HTTP helpers, OB, dialogs, message bar) | `utils/processes/definition/utils.ts` |
| `view` / `form` / `item` / `grid` proxies, `CallerField` | `utils/processes/definition/scriptProxies.ts` |
| Module-scope evaluation & classifier | `utils/processes/definition/moduleScope.ts` |
| Dialog queue | `utils/processes/definition/dialogs.ts` |
| Message-bar store + severity constants | `utils/processes/definition/messageBarStore.ts` |
| Nested-process stack | `utils/processes/definition/processStack.ts` |
| Response-action dispatcher | `components/ProcessModal/utils/responseActionDispatcher.ts`, `utils/processes/definition/actionDispatcherStore.ts` |
| `OB.*` shim | `utils/ob/obShim.ts` (+ `i18n.ts`, `format.ts`, `action.ts`, `datasource.ts`, `remoteCallManager.ts`, `styles.ts`, number utilities) |
| Modal: onLoad/onRefresh, module scope, hosts | `components/ProcessModal/ProcessDefinitionModal.tsx` |
| Nested-process host (root layout) | `components/ProcessModal/ProcessStackHost.tsx` |
| In-dialog banner host | `components/ProcessModal/ProcessMessageBar.tsx` |
| onProcess | `components/ProcessModal/hooks/useProcessExecution.ts` |
| onChange | `components/ProcessModal/hooks/useParameterChangeHooks.ts` |
| onRefresh compiler | `components/ProcessModal/processView.ts` |
| Embedded grid + onGridLoad binding | `components/ProcessModal/WindowReferenceGrid.tsx` |
| Grid dictionary functions by Classic name (selection, column validator and change) | `utils/processes/definition/gridDictionaryHooks.ts` |
| Calling conventions of bound functions (Classic, New UI, manual) | `utils/processes/definition/hookConventions.ts`, `manualHandler.ts` |
| `OB.OnChangeRegistry` | `utils/ob/onChangeRegistry.ts` |
| `OB.Constants` | `utils/ob/constants.ts` |
| `isc` utilities and processing prompt | `utils/processes/definition/iscUtilities.ts`, `iscSupport.ts`, `promptStore.ts` |
| `openUrl` results (`refreshOnClose`, `windowFeatures`) | `utils/processes/definition/openUrl.ts`, `components/ProcessModal/hooks/useActionDispatchContext.ts` |
| PayScript engine (DSL) | `payscript/engine/LogicEngine.ts` |

**Backend (`erp/modules/com.etendoerp.metadata`)**

| Responsibility | File |
|---|---|
| Process metadata endpoint routing | `src/com/etendoerp/metadata/http/MetadataFilter.java`, `src/com/etendoerp/metadata/service/ServiceFactory.java` |
| Process metadata service | `src/com/etendoerp/metadata/service/ProcessMetadataService.java` |
| Process JSON builder + key rename | `src/com/etendoerp/metadata/builders/ProcessDefinitionBuilder.java` |
| Generic entity → JSON converter | `org.openbravo.service.json.DataToJsonConverter` (core) |
| Builder tests | `src-test/.../builders/ProcessDefinitionBuilderTest.java`, `...ProcessDefinitionBuilderCustomComponentTest.java` |
