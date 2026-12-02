# Opening menu entries from every place (ETC-85)

Menu entries can be opened from the drawer menu, from the recently viewed entries of the drawer, and from the
**Recently Viewed** and **Favorites** widgets of the Home page. Each entry opens the same way from all of these
places, and when an entry cannot be opened the user sees the same message in every place.

## Behavior

Every place uses one opener, `useOpenMenuEntry`. It checks the entry in this order:

| Kind of entry | Menu type | How it opens |
|---|---|---|
| External link | `External` | Its link, in a browser tab or in an in-app tab (`useOpenExternalMenuEntry`) |
| Process that opens in a window | `ProcessDefinition`, `Process` (Report and Process), Pick and Execute | The menu process modal (`ProcessDefinitionModal`) |
| Process that runs directly, Classic report | `ProcessManual`, `Report` | Etendo Classic, in a popup or a new tab |
| Classic form | `Form` | Its Classic tab in a popup (see [Application Forms](../application-forms/README.md)) |
| Classic page | `View` | The OpenUI view in a Classic popup |
| Window | `Window` | The window, with its metadata requested on click |
| Anything else, or an entry missing what it needs | | Nothing opens; the message `drawer.entryCannotBeOpened` is shown |

An entry is missing what it needs when, for example, a form has no address, a ProcessManual or Report entry has no
process URL (its process is inactive), a View has no view id or an External entry has no URL.

Result of each kind of entry in each place:

| Kind of entry | Menu | Recently viewed (drawer) | Recently Viewed widget | Favorites widget |
|---|---|---|---|---|
| Window | Opens | Opens | Opens | Opens |
| Process that opens in a window | Opens | Opens | Opens (before ETC-85: nothing happened) | Not applicable (favorites are windows) |
| Process that runs directly / Classic report | Opens | Opens | Opens | Not applicable |
| Classic form / Classic page | Opens | Opens | Opens | Not applicable |
| External link | Opens | Opens | Opens | Not applicable |
| Entry missing what it needs | Message | Message | Message | Message |

The widgets of Home check the entry against the role's menu first. If the entry is no longer in that menu, the
[entries that can no longer be opened](../unavailable-recent-entries/README.md) flow applies (ETP-6431). When the
entry is still in the menu, the widgets open the live menu entry, so data changed since the visit (a URL, a form
address) is honored. An entry opened from a widget moves to the front of the
[recently viewed items](../recent-items/README.md), as when it is opened from the menu.

The widgets prefetch the window metadata when the pointer rests on a window entry. They do not prefetch other
entries, because their id is a menu id, not a window id.

## Decisions

- **One opener for every place.** Before ETC-85 the Recently Viewed widget had its own copy of the dispatch. That
  copy skipped the process-like entries, so Process Definitions (for example "Valued Stock Report") were sent to
  the window branch with their menu id, and nothing opened. All places now share the same code, so they cannot
  drift apart again.
- **One process modal host.** The process modal is still mounted once, by the Sidebar, which is always mounted
  (also on Home). Its state lives in `menuProcessModalStore`, so any place can open it. `ProcessStackHost` is not
  reused: it serves nested processes opened by scripts (`view.openProcess`) and always runs in Process Definition
  mode.
- **A message distinct from the role message.** "Cannot be opened" (configuration) and "no access" (role,
  `OBUIAPP_NoAccess`) are different causes, so the user is not told it is a role problem when it is not. The text is
  a UI translation key for now. Moving the module texts to `AD_Message` is a separate, general effort.
- **External entries without URL reach the opener.** The drawer used to ignore them silently. It now hands them to
  the opener, which shows the message.

## Differences with Classic

Classic opens recent entries only from the menu. It has no Home widgets.

## Main files

- `packages/MainUI/hooks/useOpenMenuEntry.ts`: shared opener.
- `packages/MainUI/hooks/useOpenStoredMenuEntry.ts`: opener of stored entries (Home widgets): availability, live
  entry, recent items.
- `packages/MainUI/stores/menuProcessModalStore.ts`: state of the menu process modal, hosted by
  `packages/MainUI/components/Sidebar.tsx`.
- `packages/MainUI/hooks/useEntryUnavailableNotice.ts`: `useEntryCannotOpenNotice`.
- `packages/MainUI/hooks/useOpenLegacyMenuEntry.ts`, `packages/MainUI/hooks/useOpenExternalMenuEntry.ts`: Classic
  and External openers.
- `packages/MainUI/utils/menu/menuItemDispatch.ts`: process-like entry detection (`resolveMenuClickIntent`).
- `packages/MainUI/screens/Home/widgets/renderers/RecentlyViewedRenderer.tsx`, `FavoritesRenderer.tsx`.
- `packages/ComponentLibrary/src/hooks/useItemType.ts`: which drawer clicks reach the opener.
