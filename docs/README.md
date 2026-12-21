# WorkspaceUI Technical Documentation

This folder contains detailed technical documentation about WorkspaceUI features and architecture.

## 📁 Documentation Structure

```
docs/
├── README.md                          # This file - main index
├── architecture/                      # Architecture documentation
│   ├── overview.md                   # System overview
│   ├── data-flow.md                  # Data flow patterns
│   └── integration-patterns.md      # Integration patterns
├── features/                         # Feature documentation
│   ├── process-execution/            # Feature: Process execution
│   │   ├── README.md                # Feature overview
│   │   ├── process-definition-modal.md
│   │   ├── multi-record-processes.md # One request and one combined result for multi-record processes
│   │   ├── defaults-action-handler.md
│   │   └── window-references.md
│   ├── process-scripts/              # Feature: Dynamic process scripts (onLoad / onProcess)
│   │   └── preferences.md           # Reading ERP preferences in scripts
│   │   (process JS delivered by modules, Classic calling conventions: ../process/definition/module-scripts.md)
│   │   (process components delivered by modules, kit, styles: ../process/definition/module-components.md)
│   │   (adapting Classic code: lint, API inventory, skill: ../process/definition/module-scripts-migration.md)
│   │   (script API reference: ../process/definition/new-javascript-code.md)
│   ├── form-rendering/               # Feature: Form rendering
│   │   └── README.md
│   ├── callout-changed-field-highlight/ # Feature: Brief highlight of the fields a callout changed
│   │   └── README.md                # Change detection, timing, form and grid inline editing
│   ├── form-validation.md            # Feature: Required-field validation, server field errors and revealing them
│   ├── regional-formatting/          # Feature: Dates, times and numbers follow the regional settings of the browser
│   │   └── README.md                # The rule, where it lives, decimals per kind of number, pending
│   ├── link-fields/                  # Feature: Link (URL) fields — opening with http:// and URL validation
│   │   └── README.md                # Classic parity, validation rules, why Classic's regex is not reused
│   ├── form-keyboard-navigation/     # Feature: Tab order and focus in the form view
│   │   └── README.md                # Tab-sequence contract, initial focus, shortcuts
│   ├── classic-preferences/          # Feature: Classic interface preferences applied by the new UI
│   │   └── README.md                # Accounting tabs, start page, logout, audit, notes, personalization, page size
│   ├── product-characteristics-filter/ # Feature: Product characteristics column filter (Classic parity)
│   │   └── README.md                # Tree selection, order, AND/OR criterion, values offered per grid
│   ├── keyboard-shortcuts/           # Feature: Classic keyboard shortcuts (OBUIAPP_KeyboardShortcuts)
│   │   └── README.md                # Grammar, preference source, shortcut map per surface
│   ├── login-logout/                 # Feature: Clean session start after logout, Classic default role, login protections
│   │   └── README.md                # resetSessionState, token revocation, /meta/login-defaults, /meta/login-guard, AD_Session
│   ├── branding-logos/               # Feature: Login and sidebar logos configured in Classic (System Info, Client Info)
│   │   └── README.md                # /api/auth/login-logo, meta/login-config logos, session menu logo, fallback, cache
│   ├── session-error-handling/       # Feature: A server error is shown and keeps the session; only a 401 closes it
│   │   └── README.md                # Session rule, handlesOwnError, server answers per service, Classic parity
│   ├── match-statement/              # Feature: Match Statement process (Classic parity)
│   │   └── README.md                # Classic analysis, Confirm dialog, request params, context
│   ├── menu-search-keyboard-navigation/ # Feature: Search and keyboard navigation of the drawer menu
│   │   └── README.md                # Arrow/Enter/Escape contract, navigability rule, folders only as the path
│   ├── application-forms/            # Feature: Classic Application Forms opened from the menu
│   │   └── README.md                # Form address from the default mapping, entry points
│   ├── role-access-restrictions/     # Feature: Role Tab Access, Field Access and Process Access
│   │   └── README.md                # Read-only tabs/fields, disabled process buttons, Classic rules
│   ├── process-button-read-only/     # Feature: Read-only logic of toolbar process buttons
│   │   └── README.md                # Disabled entries, record context, multi-selection, guard
│   ├── process-file-upload/          # Feature: Maximum size of files uploaded by processes
│   │   └── README.md                # OBUIAPP_ProcessFileUploadMaxSize check before sending
│   ├── menu-entry-opening/           # Feature: Menu entries open the same way from the menu, drawer and Home widgets
│   │   └── README.md                # Shared opener, menu process modal store, cannot-open message
│   ├── recent-items/                 # Feature: Recently viewed items (drawer + Home widget)
│   │   └── README.md                # AD_Preference storage, size limit vs UINAVBA_RecentListSize
│   ├── labels-catalog/               # Feature: ERP texts (/meta/labels) and how their cache stays current
│   │   └── README.md                # ETag revalidation, no localStorage, new messages seen on reload
│   ├── unavailable-recent-entries/   # Feature: Recent documents, favorites and recents that can no longer be opened
│   │   └── README.md                # Deleted record check, role menu filter, ETMETA_RecordNoLongerExists
│   ├── selector-loading-state/       # Feature: Loading state of selectors while searching
│   │   └── README.md                # Pending search as loading, queued search, grid editor and filters
│   ├── saved-views/                  # Feature: Saved views and per-user grid configuration
│   │   └── README.md                # Widths, pinning, window layout, ETMETA_GridConfiguration
│   ├── dashboard-widget-refresh/     # Feature: Manual refresh of dashboard widgets
│   │   └── README.md                # Refresh button, loading state, auto-refresh interplay
│   ├── dashboard-widget-collapse/    # Feature: Collapse/expand dashboard widgets
│   │   └── README.md                # Header-only cards, half-row grid, ISCOLLAPSED persistence
│   ├── data-grids/                   # Feature: Data grids
│   │   └── README.md
│   ├── csv-export/                   # Feature: Export to Spreadsheet (grid query, all rows)
│   │   └── README.md                # Request params, sort by every column, Classic differences
│   ├── record-notes/                 # Feature: Notes section of the form (OBUIAPP_Note)
│   │   └── README.md                # Inline list, own-note deletion, storage rules, Classic differences
│   ├── profile-menu/                 # Feature: Profile menu feedback, current context, role switch defaults and selection by typing
│   │   └── README.md                # Password confirmation, context tooltip, accessible password panel
│   ├── grid-default-sort/            # Feature: Grid default sort as classic (order-by clause or default field)
│   ├── grid-summaries/               # Feature: Grid summary row from the dictionary, as classic
│   │   └── README.md                # Dictionary defaults, allowSummaryFunctions, window and process grids
│   ├── grid-paging-and-record-count/   # Feature: Grid paging without repeated records and the N+ record count
│   │   └── README.md                # _orderBy as classic, defaultSortField, sort indicator, manual sort precedence
│   ├── grid-implicit-filter/         # Feature: Implicit filter of the grid and failed loads (Classic parity)
│   │   └── README.md                # What changes the filter, error of window and process grids, retry
│   ├── date-column-filter/           # Feature: Date column filter (one date, range, typed dates)
│   │   └── README.md                # One date / Range switch, typed-date parsing, filter value, Classic differences
│   ├── sr-tabs/                      # Feature: Single Record (SR) child tabs
│   │   └── README.md                # 1:1, logical, no-link and same-table variants, criteria and auto-open
│   ├── property-fields/              # Feature: Grid columns of property fields (related-record paths)
│   │   └── README.md                # Field name after its path, _extraProperties, sort/filter/CSV
│   ├── tab-display-logic/            # Feature: Child tab visibility (display logic, live header values)
│   │   └── README.md                # Ancestor values, per-record auxiliary inputs, preferences
│   ├── toolbar-print-email/          # Feature: Toolbar Print and Email (Classic visibility and printing)
│   │   └── README.md                # printConfig, enable rules, classic PrinterReports delegation
│   ├── ui-visual-consistency/        # Feature: Shared styles, contrast and alignment rules (ETP-6287, ETC-94, ETC-97)
│   │   └── README.md                # Theme tokens, ellipsis, numeric alignment, label column, toolbar icons
│   ├── performance-benchmark/        # Feature: Performance benchmark and perf:compare (branch against its base)
│   │   ├── 2026-10-08-perf-compare-design.md # Local comparison workflow, statistics, pre-push warning
│   │   └── ci-check.md              # Automatic "Performance" check of PRs in the Playwright pipeline
│   └── table-state-persistence/      # Feature: Table state persistence
│       └── README.md                # Multi-window table state management
├── process/                          # Process execution internals
│   └── legacy/
│       └── manual-processes.md      # Classic process popups: iframe pipeline, file downloads/uploads
├── api/                              # API documentation
│   ├── metadata-client.md
│   ├── kernel-servlet.md
│   └── datasource-servlet.md
├── contexts/                         # Context documentation
│   ├── user-context.md             # User authentication and session
│   └── table-state-persistence.md  # Table state persistence context
├── testing/                          # Testing strategy
│   ├── session-sync-test-strategy.md
│   └── playwright-e2e/               # Playwright E2E suite: behavior, decisions, CI checks, feature probes, mocked backend
│       └── README.md
├── patterns/                         # Patterns and conventions
│   ├── react-patterns.md           # React patterns including state persistence
│   ├── accessibility.md            # Keyboard and screen reader contract: names, roles, focus, tests
│   ├── state-management.md
│   └── error-handling.md
└── troubleshooting/                  # Troubleshooting guides
    ├── common-issues.md
    └── debugging-guide.md
```

## 🎯 **How to Use This Documentation**

### For New Developers
1. Read `architecture/overview.md`
2. Review `patterns/react-patterns.md`
3. Explore specific features in `features/`

### For Existing Features
- Look in `features/[feature-name]/`
- Check `api/` for integrations
- Review `troubleshooting/` for issues

### For New Features
1. Create folder in `features/[new-feature]/`
2. Document architecture and decisions
3. Include usage examples and testing

## 📝 **Documentation Standards**

- **Markdown** for all content
- **Diagrams** using Mermaid when possible
- **Code examples** with syntax highlighting
- **Internal links** between related documents
- **Update dates** in each document
- **English language** for all technical documentation

## 🔄 **Maintenance**

- Update docs alongside code changes
- Review docs in PRs when they affect documented features
- Remove/update docs for deprecated features