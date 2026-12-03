# Application Forms (ETP-6011, ETC-53)

How the new UI opens the menu entries of type **Form**: classic Application Forms (`AD_FORM`), such
as *Generate Shipments (manual)* or *Settle / Protest Remittances*.

## Behavior

The new UI does not reimplement Application Forms. They open in a Classic popup, as other legacy
entries do:

1. The menu metadata (`/meta/menu`, built by `MenuBuilder`) gives each Form entry its `formId` and a
   `formUrl`. The `formUrl` is the address the form is served at.
2. The client opens, in a popup (`width=950,height=700`), the Classic application in kiosk mode with one
   Classic tab: the same `OBClassicWindow` tab the Classic menu opens for a Form entry
   (`obManualURL = <formUrl>`, `command = DEFAULT`, `formId`, `tabTitle` = the entry name). The URL is
   built by `buildEtendoClassicBookmarkUrl`, the one ProcessManual and Report entries already use:
   `/meta/legacy/redirect?location=<context>/?kiosk=true#<bookmark>&token=…`. That tab loads
   `security/Menu.html?url=<formUrl>&noprefs=true&hideMenu=true&Command=DEFAULT`, which frames
   `<context path> + <formUrl>`, as in Classic.
3. When the browser blocks the popup, a notice offers to open it manually with the same URL.

Forms open the same way from every entry point:

| Entry point | How the form address is obtained |
|---|---|
| Drawer menu | The menu entry itself |
| Drawer "Recently viewed" | The live menu entry with the same id and type (`useRecentItems`) |
| Home "Recently Viewed" widget | The live menu entry with the same id and type (`findLiveMenuEntry`) |
| Favorites | Not applicable: only windows can be marked as favorites |

## Form address resolution

`MenuBuilder.resolveFormUrl` resolves `formUrl` like Classic:

1. **Default mapping.** Classic only marks a menu entry as `Form` when the form has a model
   implementation (`AD_MODEL_OBJECT`) with a default mapping (`AD_MODEL_OBJECT_MAPPING.ISDEFAULT = 'Y'`).
   Classic keeps the mapping name as the entry id (`GlobalMenu.linkMenus`) and opens it
   (`manualUrl` in `application-menu.js.ftl`). The new UI emits the same value.
2. **Fallback.** For any other entry, the address is derived from the Java class name, as
   `/ad_forms/<SimpleClassName>.html`. When the form has no class name, `formUrl` is not sent.

The client uses `formUrl` as is. The bundled `utils/processes/forms/data.json` is only a fallback for
backends that do not send `formUrl`.

## Why the Classic application (ETC-53)

Until ETC-53 the popup loaded `security/Menu.html` directly, as its top page. Forms without
SmartClient components worked, but forms that embed them did not. *Settle / Protest Remittances*
showed the *Business Partner* label without its field, reported errors while loading and did not
let the user change or extend the selection of its grid. The cause is that Classic always runs a
form inside its application:

- The SmartClient resources a form loads (`OBCLKER_Kernel/StaticResources` in classic mode) take the
  `OB` object, with its labels (`OB.I18N.labels`), from the Classic application window
  (`getFrame('LayoutMDI')`). Without that window, the labels are missing, the resources stop
  loading and no SmartClient component (such as the `OBUISEL` selectors) is created.
- The Classic scripts of the form (`getFrame`, `setProcessingMode`...) expect the real frames of
  `Menu.html` under the Classic application. When the form's `onLoadDo` fails, the rest of the
  initialization of the page does not run.

Opening the Classic tab inside the Classic application, as the Classic menu does, gives every form,
from core or from any module, the context it was written for, with no per-form code. The other
approaches were discarded: imitating the Classic application inside the popup would only copy part
of that context, and would break again with other forms.

### Why the default mapping

Core forms are mapped under `/ad_forms/`, so the derived address happened to work for them. Forms
provided by modules are mapped under their own package. For example, *Settle / Protest Remittances*
is mapped at `/org.openbravo.module.remittance.ad_forms/CancelReturnRemittance.html`. Deriving
`/ad_forms/CancelReturnRemittance.html` from the class name gave a 404 page. Reading the registered
mapping supports every form, from core or from any module, with no per-form configuration. It needs
no extra query either, because the mapping is already in the cached Classic menu tree.

## Configuration

None. A form only needs what Classic already requires: a model implementation with a default
mapping, and form access for the role.

The menu JSON is cached per role and language (`MENU_METADATA`). After a backend update, the menu
cache must be invalidated (it is cleared on Application Dictionary changes and on a full metadata
cache reset) or the server restarted, so the new `formUrl` is served.

## Differences with Classic

- The form opens in a popup window that shows the Classic application in kiosk mode, with the form as
  its only tab, instead of a tab of the Classic main window. Loading the Classic application makes the
  first opening slower than a bare form page.
- From the Home "Recently Viewed" widget, process-like entries (Process Definition, Report and
  Process, Pick and Execute) still open as before. They need the process modal, which only the
  drawer menu hosts. Forms, ProcessManual, Report and View entries open as from the menu.

## Main files

| Layer | File |
|---|---|
| Form address (backend) | `com.etendoerp.metadata/src/com/etendoerp/metadata/builders/MenuBuilder.java` (`addFormInfo`, `resolveFormUrl`) |
| Backend tests | `com.etendoerp.metadata/src-test/src/com/etendoerp/metadata/builders/MenuBuilderTest.java` |
| Classic popup URLs and openers | `packages/MainUI/utils/menu/legacyMenuEntry.ts` (`buildFormUrl`) |
| Classic tab bookmark URL | `packages/MainUI/utils/url/utils.ts` (`buildEtendoClassicBookmarkUrl`) |
| E2E (`@regression`) | `playwright-tests/e2e/regression/11_Navigation/NAVfApplicationFormFromMenuTest.spec.ts`: a core form opens inside the Classic application |
| Classic entry opener hook | `packages/MainUI/hooks/useOpenLegacyMenuEntry.ts` |
| Drawer menu dispatch | `packages/MainUI/components/Sidebar.tsx` (`handleClick`) |
| Home widget | `packages/MainUI/screens/Home/widgets/renderers/RecentlyViewedRenderer.tsx` |
| Legacy fallback addresses | `packages/MainUI/utils/processes/forms/data.json` |

Related: [Recently viewed items](../recent-items/README.md).
