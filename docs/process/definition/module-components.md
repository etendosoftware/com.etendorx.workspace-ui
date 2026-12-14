# Process Components Delivered by Modules

A process whose dialog is not a list of parameters — a barcode scanner, a provider chooser, a grid with its own
behaviour — renders a **module component**: a React function component written in the JavaScript of the module
that owns the process. This is how Classic works too: a Classic module writes its own popup (`isc.OBPopup`) in its
`web/<javaPackage>/js/` files. Core, bundle and customer modules all use the same mechanism; the New UI does not
carry process-specific components.

The component lives in the module's `newui/` folder, next to the rest of its New UI JavaScript
([module-scripts.md](./module-scripts.md)). It is plain JavaScript the browser runs as is, written with JSX-like
templates (`html`), and it is built from the same pieces the New UI uses, so it looks like the rest of the New UI.

## Quick start

```
<module>/web/<javaPackage>/newui/
  manifest.json
  ACME_Scanner.js        # component + process code
  ACME_Scanner.css       # generated: the classes the component uses
```

```json
{ "apiVersion": 1, "files": ["ACME_Scanner.js"], "styles": ["ACME_Scanner.css"] }
```

```js
OB.ACME = OB.ACME || {};

OB.ACME.LABELS = {
  en: { title: 'Scan products', done: 'Done', cancel: 'Cancel' },
  es: { title: 'Escanear productos', done: 'Listo', cancel: 'Cancelar' }
};

// 1. The component: a React function component. `props.kit` is the New UI API (see "The kit").
OB.NewUI.components.register('ACME_Scanner', function (props) {
  const { React, html, ui, labels } = props.kit;
  const t = React.useMemo(() => labels(OB.ACME.LABELS), [props.kit]);
  const [code, setCode] = React.useState('');

  return html`<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className="w-full max-w-md rounded-lg bg-white p-4 shadow-lg flex flex-col gap-4">
      <h3 className="text-lg font-bold">${t('title')}</h3>
      <${ui.FormInput} id="acme-code" label="Code" value=${code} onChange=${(e) => setCode(e.target.value)} />
      <div className="flex justify-end gap-3">
        <${ui.Button} variant="outlined" size="large" onClick=${() => props.onClose()}>${t('cancel')}</${ui.Button}>
        <${ui.Button} variant="filled" size="large" onClick=${() => props.onClose({ code })}>${t('done')}</${ui.Button}>
      </div>
    </div>
  </div>`;
});

// 2. The process code opens it. Here, the Classic handler of a manual process (AD Handler: OB.ACME.Process.scan).
OB.ACME.Process = OB.ACME.Process || {};
OB.ACME.Process.scan = async function (params, view) {
  const result = await openComponent('ACME_Scanner', { recordId: params.button.contextView.viewGrid.getSelectedRecords()[0].id });
  if (result && result.code) {
    await callAction('com.acme.ScanHandler', { code: result.code });
    params.button.contextView.refresh();
  }
};
```

```bash
# 3. From the client repository: generate the style sheet from the classes the files use.
node scripts/ui-extensions/module-css.mjs <module>/web/<javaPackage>/newui --out <module>/web/<javaPackage>/newui/ACME_Scanner.css
```

Without this repository, write a plain CSS file instead, with class names prefixed by the module: it is what the
public migration guide describes.

Deploy the module (`smartbuild`) and reload the page: no New UI rebuild is needed.

## Registering and opening

| API | Where | What it does |
|---|---|---|
| `OB.NewUI.components.register(name, Component)` | module files | Registers a function component under a name. A name registered again is replaced, so a module can replace the component of a module it depends on (files run in dependency order). |
| `OB.NewUI.components.get(name)` / `.names()` | module files | The component of a name / the registered names. |
| `openComponent(name, props)` | script scope (also `OB.NewUI.openComponent`) | Shows the component with `props` and resolves with the value it passes to `props.onClose(value)`. Rejects when no module registered the name. |

- **Names** carry the module prefix (`OBWPL_PickValidate`, `ETRX_MiddlewareToken`), as Classic class names do.
- **Who opens it.** Any hook or handler: a manual-process handler (the usual case, as in Classic), an `onLoad`, an
  `onProcess`, a parameter change. The opening code awaits the promise; a manual handler that awaits it keeps the
  process dialog alive until the component closes, so its messages and reloads still reach the window
  ([module-scripts.md › Manual processes](./module-scripts.md#manual-processes)).
- **One at a time.** The component replaces the content of the process dialog while it is open, where the New UI
  draws its own process dialogs. Closing the dialog closes it, resolving `undefined`.
- **Its props** are the `props` given to `openComponent`, plus `onClose(result?)` and `kit`. Pass data, not
  functions of the dialog: the component may outlive nothing but its own promise.
- **Errors.** A component that throws while rendering is closed (the promise resolves `undefined`) and the error is
  logged with its name; the dialog keeps working. An error in an event handler is the component's to handle (show it
  with `ui.ErrorAlert`, as the examples do).

## Writing components with `html`

`html` is [htm](https://github.com/developit/htm) bound to React: JSX written as a template string, without a build.

| JSX | `html` |
|---|---|
| `<div className="p-4">{text}</div>` | ``html`<div className="p-4">${text}</div>` `` |
| `<Button onClick={go}>OK</Button>` | ``html`<${ui.Button} onClick=${go}>OK</${ui.Button}>` `` |
| `<>…</>` | ``html`<${React.Fragment}>…</${React.Fragment}>` `` |
| `{items.map((i) => <li key={i.id}>{i.name}</li>)}` | ``${items.map((i) => html`<li key=${i.id}>${i.name}</li>`)}`` |
| `{cond && <Alert />}` | ``${cond && html`<${ui.ErrorAlert} … />`}`` |
| `&nbsp;` | `${' '}` |

- Use React attribute names: `className`, `htmlFor`, `strokeWidth`, `onClick`.
- Every interpolated value goes inside `${…}`, attribute values included (`value=${qty}`, `min=${0}`).
- Template strings cannot hold comments; put them in the JavaScript around.
- Hooks come from `kit.React` (`React.useState`, `useEffect`, `useMemo`, `useRef`…), with the rules of hooks.
- Follow the accessibility rules of the New UI ([patterns/accessibility.md](../../patterns/accessibility.md)):
  buttons with a name (`aria-label` for icon buttons), labels bound to inputs, keyboard reachable controls.

## The kit

`props.kit` is frozen and versioned (`kit.version`). Members are only ever added, so a module written for one
version keeps working on later ones.

| Member | Contents |
|---|---|
| `React` | React itself (hooks, `Fragment`). |
| `html` | JSX-like templates bound to React. |
| `ui.Button` | The New UI button (`variant`: `filled` / `outlined`, `size`: `large`…). |
| `ui.FormInput` | Labelled text or number input (`id`, `label`, `type`, `value`, `onChange`, `onKeyDown`, `placeholder`, `min`, `max`, `inputRef`, `colSpan` of a 12-column grid). |
| `ui.BarcodeInputRow` | Input plus a button on one row (`id`, `label`, `value`, `onChange`, `onKeyDown`, `placeholder`, `inputRef`, `onValidate`, `validateDisabled`, `validateLabel`, `colSpan`). |
| `ui.ValidateButton` | A filled button aligned with the inputs of the row (`onClick`, `disabled`, `label`). |
| `ui.ErrorAlert` | Inline error with a close button (`title`, `message`, `onDismiss`). |
| `ui.ConfirmDialog` | Alert card over the dialog (`state: { open, message, onConfirm }`, `title`, `closeLabel`, `onClose`). |
| `ui.ResultMessageModal` | Result card with icon by type (`result: { type, title, text }`, `closeLabel`, `onClose`, `navigationLink`). |
| `ui.Loading`, `ui.LoadingOverlay` | The New UI spinner, alone or over the page. |
| `ui.icons` | Icons by name: `alertCircle`, `calendar`, `checkCircle`, `close`, `hardDrive`, `key`, `mail` (SVG components, used as `<${ui.icons.close} className="h-5 w-5" />` inside `html`). |
| `utils.parseSmartClientMessage(html)` | `{ text, tabId, recordId }` of a server message that carries an `openDirectTab(...)` link. |
| `utils.INITIAL_CONFIRM_DIALOG` | The closed state of `ui.ConfirmDialog`. |
| `callAction(handler, payload, { queryParams })` | The kernel call of the script that opened the component (same as the script-scope `callAction`: authenticated, body as given, response nested in `data` and spread). |
| `OB` | The `OB` of the opening script (`OB.PropertyStore`, `OB.I18N.getLabel`, `OB.Utilities.Action.executeJSON`…). |
| `user.id` | The session user. |
| `language` | The user's language (`es_ES`). |
| `labels(dictionary)` | Returns `t(key)` for `{ en: {…}, es: {…} }` (full codes such as `es_ES` also work): the user's language, then English, then the key itself. Nested keys with dots. |
| `notify({ type, title, text, link, duration })` | The window notification of process results (`success` / `warning` / `error` / `info`); `link: { label, tabId, recordId }` adds a link that opens that record; it stays until closed unless `duration` is given. |
| `openTab(tabId, recordId)` | Opens a tab on a record, as the "check status" links of the process results do. |

**Texts.** A module ships its texts in a `labels` dictionary, in every language it supports. Texts that already
exist as `AD_Message` can be read with `kit.OB.I18N.getLabel(key)`; moving every component text to `AD_Message` is a
later, general effort.

## Styles

The New UI styles with [Tailwind](https://tailwindcss.com) and compiles only the classes found in its own sources.
A class that only a module uses has no rule in the page, so **a module ships the CSS of its components**:

1. Write the component with the New UI classes (`p-4`, `text-sm`, `bg-(--color-baseline-10)`…), whole: Tailwind
   finds only literal names. `'text-' + align` produces nothing; use a map such as
   `{ left: 'text-left', right: 'text-right' }`.
2. Generate the sheet with the client tool, which compiles exactly those classes with the New UI's own Tailwind
   version, theme (`@theme`) and variants (`dark:`) from `packages/MainUI/app/styles/global.css`:

   ```bash
   node scripts/ui-extensions/module-css.mjs <module>/web/<javaPackage>/newui [--out <file.css>]
   ```

   Run it again after changing the classes, and commit the output (it says it is generated).
3. Declare it in the manifest: `"styles": ["<file>.css"]`.

The New UI adds the sheets to the page once per session (one `<style data-newui-module-style>` each) and removes them
on logout. The generated rules are the ones the New UI itself would generate, so a class means the same inside and
outside the New UI; theme values come from CSS variables, so the dark theme applies too.

The generated rules apply **only inside module components**. Every rule is scoped to
`:where([data-newui-module]) <selector>` and the theme variables (`:root`) move to `[data-newui-module]`; the host
renders each component inside a `display: contents` element with that attribute. A global sheet would override the
New UI's own utilities across the page (they share names and specificity, and the module sheet comes later), so
unscoped rules broke other screens. `:where()` adds no specificity, so a class weighs the same as in the New UI.
Elements a component renders outside its own tree (a portal to `document.body`) do not get the module rules: use
`kit.ui` pieces for overlays. Plain CSS files in `styles` are not scoped: prefix them as described below.

**Plain CSS** works as well (any file in `styles`): prefix its class names with the module prefix
(`.acme-scanner-row`) so they cannot collide, and use the New UI variables (`var(--color-baseline-10)`) to follow the
theme.

## Testing and debugging

- The files appear in the browser developer tools as `newui/<javaPackage>/<file>` (breakpoints work).
- Logic kept in plain functions next to the component (loading, scanning, totals) can be run in Node with stubs
  of `callAction` and `OB`, as the bundled modules do.
- Check the component in the New UI against the design: same structure and classes as the New UI dialogs.
- Bundle modules are tested with unit and manual tests; Playwright covers core and platform flows only.

## Examples

| Module | Component | Opened by |
|---|---|---|
| `org.openbravo.warehouse.pickinglist` | `OBWPL_PickValidate` (`newui/OBWPL_ValidateComponent.js`) | `OB.OBWPL.Process.validate` (Validate Picking List) |
| `org.openbravo.warehouse.packing` | `OBWPACK_Packing` (`newui/OBWPACK_PackingComponent.js`) | `OB.OBWPACK.Process.create` / `createHeader` (Create Packing, Create Packing Header) |
| `com.etendoerp.etendorx` | `ETRX_MiddlewareToken` (`newui/ETRX_MiddlewareToken.js`) | `OB.ETRX.middlewareToken.getMiddlewareToken` (GetMiddlewareToken) |

Each file keeps the Classic handler name, loads its data, opens the component and reloads the tab when the component
reports that it processed. These three components were part of the New UI until 2026-12-09
(`GenericWarehouseProcess`, `MiddlewareTokenProcess`); they moved to their modules without visual changes (verified pixel by pixel).

## Differences with Classic

| Area | Classic | New UI |
|---|---|---|
| Building block | SmartClient classes (`isc.OBPopup`, `isc.DynamicForm`, `isc.OBGrid`) | React function components with the kit's building blocks |
| Where it is shown | a popup opened in the tab (`view.openPopupInTab`) | the process dialog, which the component fills while it is open |
| Result | callbacks of the popup | the value passed to `onClose`, awaited by the opening code |
| Styles | the module's CSS and the skin | the module's generated or plain CSS on top of the New UI theme |

## Main files

- Client: `utils/processes/definition/moduleComponentStore.ts` (registry, `openComponent`, pending requests),
  `components/ProcessModal/moduleComponents/` (`ModuleComponentHost.tsx`, `kit.tsx`, `ProcessModalShared.tsx`,
  `processModalUtils.ts`), `utils/processes/definition/uiExtensions.ts` (style sheets),
  `components/ProcessModal/ProcessDefinitionModal.tsx` (renders the host), `scripts/ui-extensions/module-css.mjs`.
- Backend (`com.etendoerp.metadata`): `service/UiExtensionsService.java` (`styles` of the manifests).
