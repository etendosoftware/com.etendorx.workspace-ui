# UI Visual Consistency — Alignment, Contrast and Shared Styles (ETP-6287, ETC-94, ETC-97)

A visual pass over the new UI (login, home, sidebar, header menus, grid, form, child tabs, modals and
dark mode, at 1440 × 900 and 1280 × 720) found details that did not match the design or each other.
This page records the rules the fixes follow, so new components keep them. Layout of the screens and
behavior are unchanged.

Contrast follows WCAG AA: 4.5:1 for text, 3:1 for icons and control borders. Every value below was
checked in light and dark mode.

## Rules

### Colors come from theme tokens

A hard-coded hex value or Tailwind arbitrary color does not switch with the theme, and was the cause of
every dark-mode defect found (white text on a light lilac focused field, invisible select icons, the
pastel Copilot panel). Colors are tokens defined in `app/styles/global.css`, in `:root` and again in
the `html[data-theme="dark"]` block. Tokens added by this task:

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ui-field-focus-bg` / `-fg` / `-border` | `#ece8f6` / `#2a1757` / `#2a1757` | `#2d2650` / `#c8bff4` / `#8b7bdc` | Focused or open form field |
| `--ui-banner-accent`, `--ui-banner-cta`, `--ui-banner-cta-hover` | same in both themes | — | "What's new" banner, whose surface is dark in both themes |
| `--ui-switch-off` | `#74777f` | `#8b8e9a` | Outline and thumb of an "off" switch (4.5:1 on the card) |

Text that needs to read on the light lilac header or the footer uses `--ui-text-soft`, not
`--ui-text-muted` (3.2:1 on the header gradient).

Field icons (clear, chevron, calendar, eye, link) take their color from `utils/form/activeFieldColors.ts`:
`fieldIconColor(active)` gives `ACTIVE_ICON_COLOR` (`--ui-field-focus-fg`, the text color of a focused
field) or `IDLE_ICON_COLOR` (`--color-transparent-neutral-60`, 3:1 or more at rest in both themes). The
focused color must follow the focused background: a fixed `#2a1757` left the icons at 1.1:1 on the dark
focused field. The idle favorite stars of the sidebar and the window title use the same idle color.

Filled controls that open or are hovered (the "Available Process" button) use the accent with white text,
like "New Record": `--color-dynamic-main` with its contrast text is light on light in the dark theme.

### Primary actions use the accent

The filled `Button` and the confirm button of `BasicModal` (used by `ConfirmModal` and `StatusModal`)
use the accent (`--ui-accent` / `dynamicColor.main`) instead of black.

Switches (form `Switch` and the `Toggle` of the columns panel) differ by fill, not only by the thumb
position: "on" is a track filled with the accent and a white thumb; "off" is an empty track with a grey
outline and a smaller grey thumb (`--ui-switch-off`). A filled bluish "off" track read as "on".

### Text that does not fit ends in an ellipsis

- Grid cells are flex boxes, where a bare text node cannot end in an ellipsis. Every cell value is
  rendered inside a span with `TRUNCATED_CELL_CLASSES` (`utils/tableColumns.tsx`), including the
  fallback of the color-tag wrapper in `useColumns` and the link buttons of reference columns.
- Text inputs reserve 44px on the right for the clear icon and use `text-ellipsis`. Their clear icon
  shows only on hover or focus (`CLEAR_ICON_VISIBILITY_CLASSES` in `utils/form/focus.ts`), like the
  clear icon of the selectors.
- The search box of a selector ends its hint in an ellipsis when it does not fit and shows the full hint
  on hover. Chrome does not apply the ellipsis while the box has the focus, which is how it opens.
- Home widget chips stay on one line and show the full name in their `title`.
- Home widget empty messages use `WIDGET_EMPTY_TEXT_CLASSES` (`--ui-text-muted`, 4.5:1 on the card;
  baseline-60 was violet in the light theme and read as a link) and say why
  the widget is empty in the user's language (`dashboard.widget.empty*`, for example "No pending alerts.
  You're all caught up."), instead of a lone dash.
- An empty Notifications widget shows "View all" on the row of its empty message, not on a row of its own.
- Every home widget uses the same card surface (`WIDGET_CARD_THEME`) in both themes; a coloured icon of
  its type (`WidgetTypeIcon`, same icons and colours as the "Add widget" dialog) tells them apart.
  Coloured cards (near-black, then lilac favorites, yellow recent documents) blended with the page
  gradient or clashed with it.

### Numbers align to the right, header included

`utils/table/numericAlignment.ts` holds the shared header props (`align: "right"`, which MRT lays out
on the right) and the cell classes. They apply to numeric references (`isNumericReference`) in the
window grids, the selector modal and the pick-and-execute grids. Read-only numeric columns of a
process grid keep the formatted cell built by `useColumns`; a field that carries its reference only on
`field.reference` gets it copied to `column.reference` (`withColumnReference`).

### Form label column

Form fields and process parameters share `FieldLabelRow`: label, dotted leader and required mark.

- The label column takes 45% of a single column (it was a third, which left about five characters at
  1280px). A field spanning several columns keeps the same absolute label width.
- The required mark sits at the end of the column, in a slot that is kept empty for optional fields,
  so the asterisks of a column line up.
- The leader keeps a minimum width, so it never shrinks to a few stray dots. It is hidden only when the label column
  is narrower than 144px (a form shown next to its grid): the label needs that space more, and would break words
  such as "Currency" in two (ETC-97).
- The mark is the same SVG asterisk in forms and process modals (accessible name `required`).
- A long name uses up to three lines of 16px (`components/Label`), which fit in the 48px of a field row, so it never
  moves other fields. Two lines were not enough: at 1440px they cut "Number Of Days Overdue: Group One" right before
  the word that tells the four fields of Payables Aging Schedule apart. A name that fits in one line keeps its place
  (ETC-97).

### Cut texts can always be read

The name and the value of a field can still be longer than their space. `FieldFullTextTooltip` wraps the name and the
control of every form field (`BaseSelector`) and process parameter (`ProcessParameterSelector`), and shows the full
text of those that are cut, in one tooltip, when the pointer is over the field or the keyboard reaches it (ETC-97).
When everything fits, it does nothing.

- A component declares a text that can be cut with `fullTextProps()` (`utils/form/fullText.ts`). Marked today: the
  field name, the value of the list, table, search, tree and attribute set selectors, the chips of the multiple
  selector and read-only text inputs. A hidden password is never marked. A new selector only needs the mark.
- The text is measured and read from the screen when the tooltip is about to show, so it follows the width of the
  window, the labels set by scripts and the last value picked.
- The tooltip wraps the whole field because a read-only control ignores the pointer.
- The help of a field is the native `title` of its row. While something is cut, the tooltip replaces it and shows the
  help below the full text, so two tooltips never show at once. The keyboard focus shows only the full text: help on
  every Tab would get in the way.
- With the tooltip open by the keyboard, the first Escape closes the tooltip and the next one the process window.
- The options of a dropdown with a single column, and of the tree selector, use as many lines as they need. The
  lists with several columns still cut each cell.

`Tooltip` (ComponentLibrary) supports it with `resolveTitle`, which computes the title each time.

### Actions inside the input box

The record search magnifier of FK fields is shown inside the select box, after its clear icon, so the
field keeps the full width of its column. `FieldTrailingActionContext` lets the field offer the action
and the `Select` host it; the host registers before paint, and an input that cannot host it leaves the
action outside, as before. The Classic popup search of `LegacySelectorAffix` uses the same mechanism.
The action goes after the clear icon: that icon appears on hover, and a press must not move the
action between mouse down and mouse up.

Process selectors (`ProcessSelectorActions`) offer their magnifier through the same context, so a selector in a
process window has the width, icons and states of the same selector in a form; the "+" stays beside the box, as in
the form (ETC-94). The multiple selector (`MultiRecordSelector`, form and process) draws its magnifier inside its
chips box with the same classes (`getSearchActionClassName(true)`). Before, both showed a 32px round button beside
the box, which made those fields narrower than the text fields of the same window.

The whole box of the multiple selector opens its popup, not only the magnifier (ETC-94): a click anywhere but on a
chip, or Enter, Space or Ctrl+Enter with the focus on the box. Empty, it shows the same "Select an option" text as
the other selectors. The click area is a real button that lies behind the chips instead of wrapping them, because a
button cannot contain other controls (the delete icon of each chip). It is the only tab stop of the box besides the
chips, so the magnifier, which does the same, is for the mouse only. Read-only, the box opens nothing.

### Process fields look like form fields

Process parameters reuse the selectors of the form, and must not differ from them (ETC-94):

- A text parameter (and any reference without a selector of its own, such as Long Text) is drawn with the form
  `TextInput` (`ProcessModal/selectors/GenericSelector.tsx`): bottom line, 42px height, clear icon, and the dotted
  disabled style. It had its own full grey border and a grey read-only fill. Its value, validation and registration
  (`register(name, { required, disabled })`) are unchanged.
- A quantity parameter receives its read-only state (`QuantitySelector isReadOnly`); it was never passed.
- Long Text, Window and attribute set parameters stay one-line text inputs: the form uses a text area or the
  attribute selector for them, which is a behavior change out of the scope of this rule.

### Toolbar icons

Four toolbar icons stored in `ETMETA_TOOLBAR_BUTTON` did not match the monochrome outline set: the
full-color Excel logo of Export to spreadsheet and the solid Advanced filters, Tab control and Show
table and form glyphs. `utils/toolbar/actionIcons.ts` replaces them, by action, with outline SVGs in
the same ink as the other database icons. They render through the same `<img class="icon-base64">`,
so hover, disabled and dark mode keep working through the existing global rules. Any other button,
including module buttons, keeps its database icon. Refresh no longer has a filled circle.

### Disabled icons look disabled

The grid extras of the toolbar (fullscreen, previous / next record) take the toolbar ink only when
enabled (`EXTRAS_SLOT_CLASSES`); forcing it on every button made a disabled "previous record" on the
first record look exactly like the enabled "next".

### Home buttons

"Add widget" is filled with the accent, like "New Record" (a 5% grey chip was about 1.2:1 against the
page). "Read more" is a light button with dark text on the dark banner (`--ui-banner-cta`,
`--ui-banner-cta-fg`): 11.5:1 against the banner, where the violet one was 1.4:1.

### Disabled filled buttons stay readable

New, Save Changes and Available Process were the accent faded to 20% when disabled (about 1.3:1). They
now turn into a neutral chip with soft text and a dark icon (`PRIMARY_DISABLED_CLASSES`,
`utils/toolbar/constants.ts`), above 6:1 in both themes.

### Option tiles keep their size

The tiles of Quick Setup (interface scale, favicon badge) keep a 1px border in both states; the selected
one adds an inset ring and the field focus surface (`--ui-field-focus-bg`), which is dark in dark mode,
so it does not look bigger and the colour swatches keep their contrast.

### Modals and panels are flat

Modals and panels use the flat card surface (`--ui-card-bg`) in both themes. The status and confirm
modals, the process result card and the Copilot panel had a tinted gradient (green, red, yellow,
pastel); the type of message is now shown by the round coloured icon of `StatusIconBadge` (a warning
badge in `ConfirmModal`) and by the coloured title of the process result.

The Copilot panel is anchored to the content area: from below the top bar to above the status bar, on
the 16px right margin.

### Menus, tooltips and panels

- Every round toolbar icon button carries `toolbar-icon-button` (`ToolbarSection`); a global rule turns
  its icon white on the dark hover fill, for every action, including Personalize Form, Tab control and
  module buttons. Refresh is transparent at rest but keeps the accent fill on hover.
- Tooltips hide when their trigger is pressed (`Tooltip`), so they never cover the menu or panel the
  button opens.
- `Menu` keeps a menu taller than the room next to its button attached to it and limits its height
  (`computeMenuVerticalPlacement`); it no longer jumps to the top of the screen over the header.
- Row, header, Save View and process menus share `utils/menuClasses.ts`: 13px text and separators
  that span the whole menu.
- The sticky grid header is opaque: Material React Table ships it at 0.97 opacity, and the rows
  scrolled under it showed through the filter band.
- The grid search box opens right under its toolbar row, aligned with its right edge
  (`computeSearchBoxPosition`), instead of a fixed place at the top right.
- The "Available Process" button sits beside the scrolling toolbar icons, so a narrow row does not cut
  it.
- Below 1920px the Help panel floats over the workspace instead of pushing it. The panel is 42rem
  (672px) wide: pushing left the window narrower than at 1280px, and at 1440px the labels and values
  were cut to three letters and the toolbar buttons overlapped.

### Process grids look like the window grid

The grids of process modals (`WindowReferenceGrid`) use the styles of the window grid
(`components/Table/styles.ts`) through `ProcessModal/processGridStyles.ts`: two-band header (labels,
then filters), 32px rows, 13px text, column actions and sort icons shown on hover, empty filters at
rest and the selected row colour. Their filters were already the same components (`useColumns`).
Material React Table uses the header sx of a column instead of the one of the table, so a system column that sets
its own header sx loses the bands. The Actions column merges its centering into the grid header
(`withHeadCellSx`), and the checkbox column of the selector popup (`SelectorModal`) sets no sx at all: the grid
rules already center a checkbox column (ETC-94). Before, both headers looked different from the rest of the row
(the popup one had a fixed grey fill).
Differences kept on purpose: the grid has a fixed height and a closed frame, because it stands alone in
the modal, and a small bar above it (selection count, add row, implicit filter, filters, columns,
fullscreen) in the toolbar button style, since a modal has no window toolbar. Summary functions and
grouping of the window grid are not offered there. The density toggle was removed: rows keep the
window grid height.

### Other layout details

- Header buttons, including the theme toggle, are 40px with the same 4px gap and 24px icons.
- Content starts 12px from the menu: windows have 8px of side padding plus the 4px inset of their toolbar
  and grid, the home page 12px. The back arrow of the top bar and the home button of the tab bar start on
  that same edge (`utils/workspaceEdge.ts`). It was 20px, which wasted width.
  The first child tab starts on the left edge of the child toolbar and grid (`SUB_TABS_BAR_PADDING`).
- Sidebar (`ComponentLibrary/.../Drawer/spacing.ts`): every box keeps the same 12px gutter on both sides
  (header, search box, "Recently Viewed" and its chips, hover and selected backgrounds). Entries have 8px
  of inner padding on both sides at every level and an icon slot as wide as the icon, so the search
  magnifier, the menu icons and the "Recently Viewed" chips share one column; the chips are compact (12px)
  so several fit per line; each level adds 8px on the left only
  (`getMenuRowIndentStyle`), so icons step in and chevrons stay in one column. Nested sections used to take
  8px per level from both sides, which moved the chevrons of deep levels and narrowed their background.
  The keyboard highlight looks like a hovered entry, so only the open window looks selected.
- Home: the default layout comes from the SYSTEM rows of `ETMETA_DASHBOARD_WIDGET` in
  `com.etendoerp.metadata`, not from the client. It fills the four columns: Recently Viewed (1), Recent
  Documents (2, document identifiers are long) and My Favorites (1). Notifications spans the second row:
  it lists the pending alerts of the user, with the same rule as the bell of the header (the resolver
  used to read an `AN_Note` entity no module provides, so it always showed "Module not installed"). Each
  alert shows its rule name, description and local time. Alerts can be marked as read one by one or all
  at once (Classic "Acknowledged"; the server only changes alerts the user receives), which also updates
  the count of the bell through `ALERTS_CHANGED_EVENT`; "View all" opens Classic Alert Management, like the
  bell (`useOpenAlertManagement`).
- Home: widgets move left into columns left empty by hidden or unavailable widgets
  (`closeHorizontalGaps`, render only; positions are stored only when the user moves a widget).
- The window tab bar shows its scroll arrows and the list of open windows whenever the tabs do not fit
  (`contexts/tabs.tsx`). Opening, closing or renaming a tab changes the width of the tabs, not the one of the bar,
  so a `MutationObserver` on the tab strip updates the buttons; before, they only updated when the browser window
  was resized and the last tabs could not be reached (its scrollbar is hidden). The active tab is scrolled into view
  by its window identifier, the key its tab is registered with. Unchanged button states do not re-render the bar
  (`tabsStore.setScrollButtonsState`) (ETC-94).
- The list of open windows (`»`, `NavigationTabs/MenuTabs`) selects a window by its window identifier and closes
  after the pick. It used the window id, which every copy of a window shares and which is not a key of the window
  store, so picking an entry opened a new untitled window ("Loading...") instead of moving to the chosen one. The
  entries are keyed by window identifier and titled like the tabs (`getTitleForWindow`) (ETC-94).
- The status bar of the form wraps instead of hiding the fields past the right edge.
- The child tab panel starts at the same left edge as the parent grid and form.
- The login error hangs below the card, so the card does not move when it appears.

## Differences with Classic

None in behavior, except for long texts. Classic places the name above the field, where it has more room, and shows
the full value of a selector or a disabled text field only with the mouse (`itemHoverHTML`); here the keyboard shows it
too. As in Classic, read-only fields are out of the tab order, so their full value is read with the mouse or a screen
reader.

## Not changed

- The inner title bar of Classic process popups is Classic HTML inside the iframe; only the new UI
  frame and its Close button were aligned.
- The capitalization of the password labels comes from the `UINAVBA_*Pwd` messages of the ERP
  (see [Profile Menu](../profile-menu/README.md)).
- Texts (profile tab names, breadcrumb, identifier format) are out of the scope of this page.

## Main files

| Area | Files |
|---|---|
| Tokens | `packages/MainUI/app/styles/global.css` |
| Primitives | `ComponentLibrary/src/components/{Tooltip,Menu,Button,BasicModal,Tag,Toggle,Input/Select}` |
| Grid | `hooks/table/useColumns.tsx`, `utils/tableColumns.tsx`, `utils/table/numericAlignment.ts`, `components/Table/{styles.ts,ActionsColumn.tsx}`, `utils/menuClasses.ts` |
| Cut texts | `utils/form/fullText.ts`, `Form/FormView/selectors/components/FieldFullTextTooltip.tsx`, `components/Label/index.tsx`, `ComponentLibrary/src/components/Tooltip` |
| Process fields | `ProcessModal/selectors/{ProcessSelectorActions,GenericSelector,ProcessParameterSelector}.tsx`, `Form/FormView/selectors/MultiRecordSelector.tsx` |
| Toolbar | `utils/toolbar/actionIcons.ts`, `components/Toolbar/{TopToolbar,ToolbarSection,SearchPortal}` |
| Form | `selectors/components/FieldLabelRow.tsx`, `selectors/components/Select/FieldTrailingAction.tsx`, `selectors/{BaseSelector,GenericSelector}.tsx`, `FormView/StatusBar.tsx` |
| Modals | `utils/form/selectors/selectorColumns.tsx`, `Form/FormView/selectors/SelectorModal.tsx`, `ProcessModal/{WindowReferenceGrid.tsx,processGridStyles.ts}`, `ProcessModal/Custom/shared/ProcessModalShared.tsx`, `ComponentLibrary/.../{Modal/CustomModal.tsx,StatusModal}` |
| Shell | `components/{layout,ThemeToggle}.tsx`, `utils/workspaceEdge.ts`, `NavigationTabs/WindowTabs.tsx`, `contexts/tabs.tsx`, `stores/tabsStore.ts`, `window/SubTabsSwitch.tsx`, `ComponentLibrary/.../Copilot/CopilotPopup`, `HelpDrawer/HelpDrawer.tsx`, `Drawer/RecentlyViewed`, `ComponentLibrary/.../Drawer/MenuTitle` |
| Home | `screens/Home/widgets/{DashboardGrid,WidgetCard,CTABanner,AddWidgetDialog}.tsx`, `renderers/chipClasses.ts` |
