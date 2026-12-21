# Playwright E2E suite

End-to-end tests of the new UI against a running Etendo Classic backend, in `playwright-tests/`. CI runs the whole
suite on every PR in the `playwright-automation` Jenkins job (GitHub check "Playwright Tests"), on a freshly
installed ERP with the QA_Testing sample data and no extra modules.

Conventions for writing specs (folder layout, selector and waiting policies, recipes, how to run one spec):
[playwright-tests/CLAUDE.md](../../../playwright-tests/CLAUDE.md). Test-ID rules for components:
[data-testid-check.md](../../data-testid-check.md).

_Last updated: 2026-10-21 (ETP-5832: feature probes, regression tier, mocked-backend layer)._

## Behavior

- **Projects run in order** through `dependencies`: `support-unit` (registry/helper unit tests, no browser) →
  performance → base (login, master data, filters, linked items, feature probes) → sales → procurement →
  financial → then, side by side, `suite-05-regression` and `mocked`.
- **Two tiers, tagged in the `describe` title**: `@smoke` (every PR) and `@regression` (slower or rarer checks).
  Feature probes also carry one area tag: `@process`, `@form`, `@grid`, `@nav` or `@session`
  (`e2e/support/tags.ts`; `support/__tests__/tags.spec.ts` fails when a spec misses the tags of its folder). See
  [Tiers and tags](#tiers-and-tags).
- **Feature probes** are short specs (10–25 s) that open one window and check several behaviors of one area
  without running a document flow. See [Feature probes](#feature-probes).
- **Spec files of a project run in parallel**, up to the project's `workers` (3 for the smoke projects, 2 for
  performance; 3 is also the global limit). Each spec selects only the documents it created. See
  [Grouping and parallelism](#grouping-and-parallelism).
- **Every test starts logged out** and logs in through the UI with role "QA Testing Admin" / organization "Spain"
  (the `app` fixture). No session is shared between tests. The profile menu (role, organization, warehouse and
  "Save as default") is only opened when the login did not already land there: the `meta/session` answer of the
  login tells it (`support/sessionProfile.ts`).
- **Specs combine support components** (`e2e/support`): sidebar navigation through a window registry, toolbar
  actions and process menu entries found by label, form fields by label or AD_Field_ID, process modals (React and
  legacy), Classic "Create Lines From", lookups.
- **Static checks** run in CI before the ERP is installed (stage "Playwright Static Checks"): `tsc --noEmit` and the
  `check:e2e` ratchet, which fails when a count of unstable patterns (fixed sleeps, `force: true`, swallowed
  errors, hash test IDs, CSS-chain selectors, native value setter) goes above `e2e-ratchet.baseline.json`.
- **Flaky tests are reported**: retries stay at 2 on CI; the `flaky-summary` reporter lists the tests that passed
  only after a retry and writes `test-results/flaky-tests.json`.

## Decisions

| Decision | Reason |
|---|---|
| Login per test, no `storageState` | Specs change the role, the default role and even the user (ADMa); the Classic session keeps that context server side. |
| `{ timeout }` test details removed instead of turned into `test.setTimeout` | The option never existed (Playwright ignored it); every requested value was ≤ the project timeout that actually applied, so removing it keeps the effective timeouts. |
| Records a spec creates use `uniqueValue()` keys | Local databases are reused and `--repeat-each` runs a spec several times; fixed keys collide with unique constraints (e.g. payment term name per organization). |
| Legacy OK waits for the submit response | The wrapper modal's Close button is always on screen; closing it while the submit is in flight cancels the process request. |
| After a successful legacy process, wait for the modal to close by itself | It auto-closes ~3 s after the success message; clicking Close meanwhile left the record without selection (toolbar buttons disabled). |
| Stable `data-testid` only where no role/label exists | Codemod hash IDs change when a component file moves; Tailwind/MUI classes change with styling. |
| The `app` fixture opens the profile menu only when the session is not already in the requested role and organization | In CI the menu cost ~7 s of the 14 s a login takes, on every test, to save as default what an earlier test had already saved. Any profile change or logout made through `Auth` forgets the session read at login, so a stale value never skips the menu. |
| `actionTimeout` and `navigationTimeout` of 60 s | Without them a stuck step (6 of 9 timeouts in builds 2227–2242 were a click on the profile menu that never became actionable) burned the whole test timeout, 360–720 s, before the retry passed in ~20 s. The slowest passing steps in CI were a 14 s click, a 22 s typed text and a 6 s navigation; a call that legitimately needs longer passes its own timeout (`FILE_DOWNLOAD_TIMEOUT`, 120 s, for server-rendered files: up to 27 s in CI). |
| Video and trace on the first retry in CI, kept for every failure locally | Recording every test only to delete it when it passes cost CPU on a pod where the browsers share 4 CPUs with the UI, Tomcat and the database. A failure in CI still leaves a video and a trace of its retry. |
| `toolbar.save()` waits for the save and, for a new record, for its reload | The form reloads a new record right after saving it; a field changed in between (e.g. the payment method right after saving a header) was overwritten and the next save found nothing to save. |
| Keyboard picks reach the option by its position | A search can match several options ("1 (Spain)" also matches "2.1 (Spain)"); pressing ArrowDown once picked the second match. |
| Parallelism inside a project, projects still in sequence; 3 workers at most | See [Grouping and parallelism](#grouping-and-parallelism). |
| Retries kept, flakiness made visible | Removing retries or failing on flaky tests would block PRs on infrastructure noise; the summary keeps it visible. |
| Tags in the `describe` title, not Playwright's `tag` option | Same mechanism the smoke specs already used; `--grep` matches them either way. |
| `suite-05-regression` is a leaf project | Playwright runs dependency projects in full and ignores `--grep` there; only a project nothing depends on can be filtered out with `--grep-invert @regression`. |
| Data a probe does not test is created through the datasource (`api` fixture) | Much faster than the UI and it keeps the probe on the behavior it checks. It needs a UI login first: the CSRF token of the server-side session is set by the app's own startup requests. |
| Read-only probes and probes on their own records go to `suite-01-base` | That project waits for its longest spec (ADMb), so short probes fill idle workers almost for free. In CI, though, `suite-01-base` is bound by its total work (68 min of tests over 3 workers), not by one spec. |
| Files of independent tests run their tests in parallel (`mode: "parallel"`): GRDf, ADMe, SESb, NAVb, FRMh | They were the tail of `suite-01-base` in CI: up to 7 tests one after another in one worker. FRMk, GRDl and the PREFa files keep their order: their tests share preferences or a grid configuration. |
| A probe never takes "the first row" and never changes the user's defaults | Projects run 3 specs in parallel on one database: probes filter by their own records or fixed sample documents, and SESa never ticks "Save as default". |
| Client behavior the bare core has no data for is injected into what the UI loads (`support/processOverrides.ts`) | A process script is a module file: PRCb and PRCd add one to the module scripts the UI loads (`addModuleScripts`, before the login), give the process the name of its function, and block the Java handler so nothing executes. The core has no process button that can be shown read-only either; PRCf sets a read-only logic on a field (`overrideField`). Nor a process with a file parameter a probe can run: PRCg gives Add Payment a single Upload File parameter. Nor a button that runs a multi-record `com.smf.jobs` process (Bulk Completion comes from a module CI does not install): PRCh and PRCn wire the Sales Invoice "Process Invoices" button to the core "Process Invoices" definition, with the metadata the backend serves for it (`support/flows/salesInvoices.ts`), and run the real handler. |
| Global configuration a probe needs is created for the user and the window only, and removed in `afterEach` | GRDd enables `OBUIAPP_GroupingEnabled` (only the F&B sample client has it); `afterEach` still runs with the page open when a test times out, a `finally` does not. Shared helpers: `support/flows/preferences.ts` (create for a window, log in again to read them, remove). |
| A preference that cannot be scoped to a window is injected into the answer of `meta/preferences` (`overridePreferences`) | `StartPage` and `LogoutRedirectURL` are read without a window: created for real they would reach every spec logged in as admin meanwhile. The sample client has no role without administration rights either, so PREFa lowers the `userLevel` of the session answer (`overrideSessionRole`); the server keeps its own checks. |

## Grouping and parallelism

All specs share one ERP database. Projects (`playwright.config.ts`) run one after another through `dependencies`;
inside a project, spec files run in parallel up to the project's `workers`.

| Project | Specs | Workers | Shared data and why |
|---|---|---|---|
| `support-unit` | registry and helper unit tests | default | No browser, no ERP. |
| `suite-00-performance` | `performance/` | 2 | Measures timings: runs first and alone so no smoke spec loads the server while it measures. Kept at the value it had. |
| `suite-01-base` | login, master data, filters, linked items, display logic, `@smoke` feature probes | 3 | Read-only specs, or records with `uniqueValue()` names. |
| `suite-02-sales` | SALa–SALd | 3 | Customer Barcelona and Customer A; each spec selects only its own orders, shipments and invoices. |
| `suite-03-procurement-landed-cost` | PROe | default | Same dependency as `suite-03-procurement`, which is limited to 2 workers: the third one is free for PROe, the longest spec of the group, from the start instead of last (alphabetical order). It runs the client-wide "Costing Background" process, which does not change the others' documents. |
| `suite-03-procurement` | PROa–PROd | 2 | Vendor A; each spec filters by its own document numbers. PurchaseOrderDisplayLogicTest runs in `suite-01-base` only. |
| `suite-04-financial-match-statement` | FINe | default | Same dependencies as `suite-04-financial`, which is limited to 2 workers: the third one is free for FINe, the longest spec of the group, from the start. FINe (Match Statement) is the only spec on Spain Bank: the matching algorithm runs on every unmatched line of the account. Its tests run in order (`mode: "serial"`) on one statement. |
| `suite-04-financial` | FINb–FINd, FINf–FINi | 2 | Customer A, Vendor A/B, Spain Cashbook; each spec selects only its own invoices and payments. FINg–FINi work on financial accounts they create and remove. |
| `suite-05-regression` | `regression/` | 3 | `@regression` probes, each on its own records or on a window no other spec uses (Currency for saved views, Country and Region for grouping). PREFa is three files that run side by side, each on preferences only its own tests read (Product and tree, Goods Transaction, login and filter messages). |
| `mocked` | `mocked/` | default | Recorded responses only: no ERP needed. Run it alone with `pnpm pw:mocked`. |

**Why projects stay in sequence.** Different projects share business partners and their pending documents and
credits: SALb and FINb both complete Customer A invoices and handle the credit FINb generates; procurement and
financial both pay Vendor A invoices. Keeping them in separate, sequential projects means only specs reviewed
together ever overlap.

**Why 3 workers.** In CI the browsers run in the same pod as the UI, Tomcat and the database (4 CPUs, 2 guaranteed,
on a Jenkins shared with other jobs). Each worker is one more browser competing with the server: with 3 workers
every test ran 5–10% slower locally while the suite finished ~17% sooner (8.6 → 7.0–7.2 min, three full runs and a
SALa/SALc ×5 parallel stress run, no retries, no failures). More workers would make responses slower and turn waits
into timeouts. The global `workers: 3` caps the total.

**Adding a spec**

1. Put it in the project of its business area (its folder).
2. It must select and process only records it created: filter grids by its own document number, never take "the first
   row" or "all rows". Shared forms list every spec's documents (Classic "Create Shipments from Orders" lists every
   booked order of the day; SALc checks only its own).
3. If it must process every pending document, or change global configuration other specs read, give it its own
   project with `workers: 1`, depending on the previous project and with the next one depending on it.
4. Run it in parallel with the rest of its project: `pnpm exec playwright test <spec> <other specs> --no-deps
   --repeat-each=5 --retries=0`.

**Changing `workers`.** Raise it only after several local full runs without retries and a CI run whose flaky summary
(`test-results/flaky-tests.json`) stays empty; tests that pass only after a retry in CI are the first sign of too
many workers for the pod.

## Tiers and tags

| Tag | Meaning |
|---|---|
| `@smoke` | Runs on every PR. Business flows (`smoke/0N_*`) and feature probes (`smoke/08_Process` … `12_Session`). |
| `@regression` | Slower or rarer checks (`regression/<area>/`), in the leaf project `suite-05-regression`. |
| `@process` `@form` `@grid` `@nav` `@session` | Area of a feature probe; the folder decides it (`AREA_FOLDERS` in `support/tags.ts`). |

The CI job still runs every project (the PR budget below is met). To leave the regression tier out of a run:
`pnpm exec playwright test --grep-invert @regression`.

## Feature probes

| Spec | Tier | Checks | Data |
|---|---|---|---|
| PRCb | smoke | Pick and Execute grid (Add Payment): it opens in the order of its datasource, with no default `_sortBy`, as Classic ([ETC-55](../../process/pickAndExecute/README.md#816-sorting-and-criteria)), selecting allocates the amount, deselecting gives it back, a numeric cell is editable, a migrated onProcess that fails stops the execution | Own payment header; the payment request is blocked |
| PRCf | smoke | Read-only logic of a process button (injected on Sales Invoice "Add Payment", reading a real auxiliary input of the record): the entry stays in the process menu but disabled, and with several records selected it is disabled while the logic is true for any of them. A display logic comparing a numeric auxiliary input (`VoidAutomaticallyCreated`, a `COUNT(*)`) against a number shows the entry in table and form view, so the input keeps the type the server sends ([ETP-5982](../../features/process-button-read-only/README.md)) | Sample invoices I/25 and I/27; nothing is run |
| PRCg | smoke | Maximum size of a file uploaded by a process (`OBUIAPP_ProcessFileUploadMaxSize`): a file one byte above 10 MB is rejected at the execute click with Classic's message and is not sent ([ETP-5982](../../features/process-file-upload/README.md)) | Sample invoice I/25; an Upload File parameter injected into "Add Payment", whose handler is blocked |
| FRMa | smoke | Display logic of fields (Product: Stocked, Bill of Materials, Linked To Product, Tax Category) and of a child tab (Bill of Materials) re-evaluated after a field change, unsaved | Sample product, not saved |
| FRMb | smoke | Editability by document status: a draft sales order is editable, a booked one read-only, "Copy Lines" only while not processed | Sample orders 50015 and 50017 |
| FRMc | smoke | Save → reload round trip of text, dates, integer, yes/no, list, table, number, price and quantity fields (Discounts and Promotions) | Own record |
| FRMe | smoke | Selector buttons in a form: the magnifying glass picks a record filtered in its popup (Sales Order business partner); the "+" opens the process that creates the record in the context of the form, and the record comes back to the field (Transaction payment → Add Payment received into the account: the typed Actual Payment is kept, the amount no invoice takes asks for an Overpayment Action and is left as credit, the payment is written into Payment and its callout sets the deposit amount) | Own payment of Customer Germany (nothing pending, left as credit); the transaction is not saved |
| FRMf | smoke | Tab display logic with the values of the grandparent: with a product category selected, "Category Price Rule Version" follows the unsaved "Included Product Categories" of the product header | Sample service "Warranty", not saved |
| FRMg | smoke | Search (reference 30) selector typeahead on the server (Purchase Order business partner): the records that match what is typed are offered even when they were not loaded with the dropdown, a request is sent to the datasource, clearing the text brings back the initial options, the hint tells the minimum of characters, and picking a found record runs its callouts ([ETP-5955](https://etendoproject.atlassian.net/browse/ETP-5955)) | New purchase order, never saved |
| FRMh | smoke | Display logic with the not-equals aliases `^` and `-` ([ETP-5996](https://etendoproject.atlassian.net/browse/ETP-5996)): the Region tab of Country and Region, with its logic written with `!`, `^` and `-`, shows for Spain and hides for Andorra, and the opposite with `'Y'` (with "starts with" it would be reversed) | Sample countries; the tab logic is overridden in the metadata for each test (`overrideTab`) |
| GRDa | smoke | Child tab follows the header selection, clone with lines, backend sort, inline edit with its callout, refresh after save | Clone of sample order 50014 |
| GRDb | smoke | Delete one and two records from the grid, unsaved-changes guard when closing a window, no deleted record back after reopening | Own categories (`api`) |
| GRDg | smoke | Tab display logic follows the row selected in the grid: "Related Products" shows only while the selected sales order line is a service (an auxiliary input the server computes for that line), never keeping a previous line's visibility, also in the line's form | Sample order 50015 (read-only) |
| GRDp | smoke | A failed load keeps the implicit filter ([ETC-98](../../features/grid-implicit-filter/README.md)): in Purchase Order, a Refresh answered with a 500 shows the error of the grid with the funnel still on, and the next Refresh asks for the filtered list again and brings its message back | None: the failure is simulated and nothing depends on the orders of the database |
| GRDk | smoke | Toolbar Print of a PrintController document ([ETP-6311](https://etendoproject.atlassian.net/browse/ETP-6311)): the request goes to the ERP proxy and the PDF is downloaded with its file name; a failed print shows the server-error toast and keeps the session | Booked sample order 50017, read-only; the PDF is simulated (generating it depends on the server compiling the Jasper report) |
| GRDj | smoke | Toolbar enablement as Classic ([ETP-6009](https://etendoproject.atlassian.net/browse/ETP-6009), [ETP-6010](https://etendoproject.atlassian.net/browse/ETP-6010)): Delete, Clone and Attachments follow the selection of the grid, Export is for the grid and not for the form, a new record has nothing to delete or clone, and a table with `deletableRecords` false disables Delete only | Sample order 50015, read-only; `deletableRecords` forced in the metadata for one test |
| NAVa | smoke | Deep link in a fresh session, URL recovery after a reload, switching open windows keeps their record | Sample records |
| NAVb | smoke | Browser Back and Forward between windows and records ([ETP-6001](https://etendoproject.atlassian.net/browse/ETP-6001)): each step restores its window and record; Back from a form with unsaved changes asks (Cancel keeps the form and adds no history entry, Discard closes the window); the steps of a window closed in the middle are skipped; Back after a reload returns to the previous step | Sample order, product; the edit of the form is never saved |
| NAVe | smoke | Sidebar search shows no empty folders ([ETP-6337](../../features/menu-search-keyboard-navigation/README.md#what-the-search-returns)): a term that matches only folder names ("transactions") shows the "no results" message; a term that matches folders and entries ("setup") shows only folders that hold an entry; clearing the search brings back the whole menu; "sales order" shows the window under Sales Management › Transactions and opens it | None: core menu, read-only |
| SESa | smoke | Organization/warehouse switch (context of new records), role switch with the keyboard alone (ETC-99: focus on Role, "S", Tab to Save; new menu), defaults kept after a new login; organization and warehouse a role or organization change fills in, and the order of both lists, as Classic (ETP-6332) | None ("Save as default" never ticked) |
| SESb | smoke | Session rule ([ETP-6311](https://etendoproject.atlassian.net/browse/ETP-6311)): a 500 shows the server-error toast and keeps the session on the same screen; a 401 returns to the login with the generic message, also from a request made outside the API clients (email configuration) and when the token of a session closed with a logout is used again (revoked by the server); an expired token returns with the session-expired message; a grid whose data fails shows its own error without the toast | None: failures simulated on one request (`answerWithStatus`), the expired token is the session's own with a past `exp` |
| PRCc | regression | OBUIAPP_Report from the menu (Payables Aging Schedule): defaults, PDF download, modal kept open; long parameter names shown in full, with a tooltip when they do not fit | None |
| PRCd | regression | Manual process (Open Close Periods): "not migrated" message without a script; a migrated script runs with the selection and the `OB` shim | Sample period; scripts set by override, handler blocked |
| PRCe | regression | Classic popup that answers with a file (Reconciliation Details): success message and an intact PDF download ([ETP-6022](../../process/legacy/manual-processes.md#39-file-downloads-and-uploads)) | Sample reconciliation of Accounting Documents EURO, read only |
| PRCh | regression | Multi-record process ("Process Invoices" of `com.smf.jobs.defaults` on Sales Invoice): one request carries every selected record, and a partial failure is reported once, as a warning ("1 … processed and 2 … failed"); the invoice with a line is completed and the two without lines stay in draft ([ETP-5983](../../features/process-execution/multi-record-processes.md)) | Three own invoices (`api`), copied from sample invoice I/25; the drafts are deleted after the test, the completed one stays |
| PRCi | regression | Pick/Edit grids of returns ([ETC-55](../../process/pickAndExecute/README.md#818-row-values-selector-cells-and-selection-scripts-etc-55)): Return from Customer gives a deselected row its delivered Returned back (twice, so a first edit never becomes the original), shows the value of the Return Reason cell and offers the reasons, and the line keeps the chosen one; Return Material Receipt fills in Receiving and the return bin on selection and its Storage Bin offers the bins of the warehouse; Return to Vendor Shipment fills in Ship Qty; Goods Movement shows an empty New Storage Bin cell without the field label | Own goods receipt and shipment of Volley Ball (`api` copies of the sample receipt 10000002 and shipment 500006, completed in the UI), own returns; Goods Movement only reads the sample reservation |
| PRCj | regression | Process hooks delivered by module files ([ETC-86](../../process/definition/module-scripts.md)): changing the Organization of Valued Stock Report runs the organization change of `com.etendoerp.reportvaluationstock` (one request to its handler per organization), and Validate Costing Rule shows its help when it opens (onLoad of core) | Own costing rule (`api`, copy of a validated sample rule with a starting date of its own year), deleted after the test; the sample client keeps no currency on its organizations, so the handler cannot answer one (as in Classic) |
| PRCk | regression | Add Payment distributes the actual payment as Classic ([ETC-86](../../process/definition/new-javascript-code.md)): from a sales invoice, an amount that covers the first invoice and half of the second selects both (not the third), the amounts and Expected Payment follow, the difference is 0, only the receipt actions are offered, and the payment is created with the outstanding of each invoice. Add Details of a Payment In numbered like an invoice of the first page (I/25) distributes its amount instead of taking that invoice for the launching record. In a G/L item row being added, typing Paid Out zeroes Received In and the other way round (Classic `glItemAmountOnChange`) | Three own sales invoices (`api`, copies of the I/25 header and lines with a unit price of 10), completed through the kernel action of Process Invoices; a draft Payment In of Customer A (`api`, AR Receipt, Spain Bank) for the I/25 outstanding plus 1, and an own draft Payment In for 0, both removed at the end |
| PRCl | regression | Add Payment opens, reloads and sends its data as Classic ([ETC-86](../../process/definition/new-javascript-code.md)): opened from a sales and from a purchase invoice, the invoice arrives selected with its pending amount as Actual Payment and no difference, whatever grid of the dialog loads first; executing it sends `actual_payment`, `converted_amount` (under its own name), `conversion_rate` 1, `issotrx` as a boolean, the action and the selected invoice with its amount, and pays the invoice. Opened with the "+" of the Payment of a new BP Withdrawal of Spain Bank, picking Vendor A lists its invoice and not Vendor B's; picking Vendor B (and the payment method of the invoice, since the partner brings its own) lists only Vendor B's | Own sales invoice (copy of I/25) and own purchase invoices of Vendor A and Vendor B (copies of the paid purchase invoice 10000016 with a unit price of 10), completed through the kernel action of Process Invoices; the transaction is never saved |
| PRCm | regression | Modify Payment Plan (APRM, hidden in the core dictionary: shown through the window metadata) validates the plan as Classic: a negative amount warns and marks the cell; less than pending marks it and disables Submit; the new row takes what is left, and once saved the first row is no longer marked, keeps its edit and the totals row adds up; removing it marks the first row again; the split is executed and the plan of the invoice has the two amounts | Own sales invoice (copy of I/25), completed through the kernel action of Process Invoices; its payment plan is read through the datasource |
| PRCn | regression | Links inside server messages ([ETC-118](../../features/server-messages/README.md)): completing an invoice whose business partner has no currency shows the message with its link, and the click closes the process and opens that business partner. A process that opens another window brings it to the front, filtered or on a record with the message sent for it, and keeps the other windows open | Own category, business partner and draft invoices (`api`), deleted after the test; the answers that open a window are simulated, since the core has no process that gives them |
| FRMd | regression | Notes and attachments of a record: add and delete | Own category |
| GRDc | regression | Saved views: save, standard view, apply, default applied when the window opens | Own view, deleted after the test |
| GRDd | regression | Count summary and grouping by a column add up to the grid rows | Grouping preference for the user and window, removed after the test |
| GRDe | regression | Tree view drag and drop: a node dropped in the middle of another becomes its child | Own product categories |
| GRDf | regression | Export to Spreadsheet of a filtered grid sorted descending: the file holds exactly the grid records, in the grid order (ETP-5998) | Sample sales orders (read-only); the header sort is reset before and after |
| GRDh | regression | Single-record child tabs filtered by their parent as classic (ETP-4641, [SR tabs](../../features/sr-tabs/README.md)): the Accounting tab of a posted invoice sends `_dummy` (its where clause filters by the invoice) and lists its entries; Business Partner › Customer, on its parent's table, keeps the `id` criteria | Sample posted invoice I/26 and Customer A (read-only); the configuration of both tabs is reset before and after |
| GRDi | regression | Default sort from the tab order-by clause ([ETP-4641](../../features/grid-default-sort/README.md)): a query-based tab (Average Cost Transactions) loads with its multi-column clause of aliases, a multi-column clause travels whole as `_orderBy` and a manual sort adds `_sortBy`, a `-documentNo` default shows its descending indicator, a tab without a clause (Product › Transactions) is sorted by the classic default field (Movement Date), a reference (Product › Price) is sorted by its name, and Sales Invoice ignores a sort stored without the `userSorted` mark, keeps the one the user chooses after a reload and goes back to Document No. once it is removed | Sample products Laptop and Final good A, account Accounting Documents DOLLAR, Payment In and Sales Invoice (read-only); the sorts of the tabs are reset before and after |
| GRDk | regression | Grid paging and record count ([ETP-6303](../../features/grid-paging-and-record-count/README.md)): Country and Region opens with `(N+ records)`, scrolling to the end loads every country once (the ids of every page the grid fetched hold no repeated one and match a read of all countries, inactive ones included) and the title then shows the exact total; a Name filter that fits in one page shows its exact count; the Country dropdown of a financial account asks for each page of options right after the loaded ones (the empty option of an optional field counts as a row, as in Classic) and loads every active country once | Core countries and the sample account Accounting Documents DOLLAR (read-only; the dropdown is closed without picking) |
| GRDl | regression | Default view on the first load ([ETP-6313](../../features/saved-views/README.md#first-load-of-the-grid)): Unit of Measure loads once, already filtered and sorted by its default view; Organization opens directly as a tree; stored column sort without default view loads once with it; stored columns without a sort (a hidden column) load once, on mount, and are still applied; an unreadable default view (500) still loads the grid; the Currency › Conversion Rates child tab loads once with its default sort; reloading the URL of a Sales Order record loads its header and its Lines once, the Lines already with the order's session properties. The spec fails when the grid does not wait for the view | Own personal views and grid configuration (Unit of Measure, Conversion Rates, Organization), deleted after each test |
| GRDm | regression | Date column filter ([ETP-6297](../../features/date-column-filter/README.md)): in Conversion Rates, "Valid From Date" filtered by one day picked in "One date" mode shows only that day and clearing shows every rate again; a range picked in the calendar includes both ends; "From" and "To" typed in the user's format filter the same rates and move the calendar; a date typed in the column filters that day; an invalid date typed in the column or in the window is reported, sends no request and keeps the applied filter (Confirm disabled). Expected counts come from a read of every rate | Sample conversion rates of QA Testing, dated 2009–2015 (read-only) |
| NAVb | regression | Keyboard shortcuts of the core preference: select/unselect all, refresh, next record, new and save | Own categories |
| NAVc | regression | Status bar previous/next and its "N / M" counter | Own categories |
| NAVd | regression | Home "Recent documents" ([ETP-6431](../../features/unavailable-recent-entries/README.md)): a document whose record was deleted shows "The record no longer exists", opens nothing and leaves the list, and stays out after a reload (removed on the server, not served from the proxy cache); a document whose record exists still opens its form on it | Two own categories tracked as recent documents through the `api` fixture; both, and their recent documents, are removed afterwards |
| CHARa | regression | Product characteristics filter ([ETP-6330](../../features/product-characteristics-filter/README.md)): the tree is sorted on each level whatever the creation order; a group checks its values and those of its inner group and filters by all of them, unchecking it clears them, and one value checked leaves the group and the characteristic partially checked; values of one characteristic combine with OR and characteristics with AND (one `exists` criterion per characteristic in the grid request), three characteristics at once, a selection with no product (empty grid), together with the Name filter, and clearing; the filter cell shows the classic text | Own characteristics (a group inside a group, values without group), values moved into their groups through the tree datasource, and seven products (one without characteristics), removed after each test; the hidden column is shown first through a metadata override of the page, not a stored grid configuration |
| PREFa | regression | Classic interface preferences ([ETP-6356](../../features/classic-preferences/README.md)): ShowAcct/ShowTrl set to No for Product hide its Accounting and Translation tabs; on Goods Transaction (read-only tab) ShowAuditDefault opens the audit section, OBUIAPP_DisableLinkedItemsSection hides Linked Items and DisableNotesForReadOnlyTabs hides the note input; dataPageSize 5 pages the grid by 5 and the grid asks for the next pages by itself until its height is filled; OBUIAPP_WindowPersonalization_Override set to No keeps an administrator personalizing and leaves a regular user picking views only; StartPage opens its record and, with `command=NEW`, a new record after a login; LogoutRedirectURL is followed after a logout from the profile; the implicit filter message over Sales Order and the single-record message after opening sample order 50017 from a link, whose "Never show this message again" is stored for the user and kept in a new session; the implicit filter message hidden by its close button until the next load, by the funnel, and for good after a reload; a broad Search Key filter on the Account Tree accounts (tree view of Element Value) refused with OBUIAPP_TooManyNodes under the limit of 200 the core ships; ShowProductCharacteristicsParents set to 1 shows each grouped value of the product form with its group ("Botella / Vidrio") | Sample product Laptop, Goods Transaction receipt, order 50017 and the Main Account chart of accounts (read-only); window preferences for the user, removed after each test; the filter message preferences, stored in the System client as classic does, set back to Y (`api.savePreference`); StartPage, LogoutRedirectURL and a regular role injected into the answers the page loads; own characteristics and product for ShowProductCharacteristicsParents, a preference of the user without window (the server reads it so), all removed after the test |
| PREFb | regression | Classic session preferences ([ETP-6356](../../features/classic-preferences/README.md)): reopening Tax Category from the menu replaces its open tab in place; with unsaved changes the prompt asks about that window alone (Cancel keeps the change, Discard shows the grid again in the same place); AllowMultiTab set to Yes for Tax Category opens a new tab while Unit of Measure keeps one; with ETRX_AllowSSOLogin the profile offers the middleware providers and the logout closes the provider session, without it neither; the login page goes to ForcedLoginURL when it is an address of the new UI and ignores a classic login address | Sample tax category VAT 20% (never saved); AllowMultiTab for the user and Tax Category, removed after each test; ETRX_AllowSSOLogin injected into the answer the page loads, and the SSO configuration, the middleware and the login configuration answered by the page (the core has no SSO; a real ForcedLoginURL would reach every spec) |

Not covered, on purpose:

- **Funds Transfer (PRCa)**: dropped while two bugs are open (see [Known issues](#known-issues)).
- **Multi Selector and DateTime fields** in FRMc: no window of the bare core with a creatable record has them (only
  process parameters do).
- **Read-only logic driven by another field**: in the bare core, every field whose read-only logic depends on an
  editable field is hidden whenever that logic is true; FRMb covers read-only logic by document status.

Pure helpers the probes rely on are covered by table-driven Jest tests in the "New UI Tests" job, not by Playwright:
`utils/criteriaUtils.ts`, `utils/tabUtils.ts`, `parseDynamicExpression` (`utils/index.ts`).

## Mocked-backend layer

The browser never calls the ERP directly: every request goes to the Next.js API routes (`/api/**`). Mocked specs
answer those requests from recordings, so the real UI runs in a real browser without an ERP.

- **Record**: `pnpm pw:record` runs the mocked specs against a running backend (`PW_MOCK_RECORD=1`): one HAR per
  browser context, then `scripts/sanitize-har.mjs` (no auth headers, cookies, passwords or session tokens) and
  `scripts/compact-har.mjs` (one gzipped HAR per spec, responses equal to the previous one for the same request
  dropped, and requests a reload aborted in flight dropped too: the replay would answer them with an empty body)
  into `e2e/mocked/recordings/<spec>.har.gz`. Regenerate after a change of `com.etendoerp.metadata` responses or of
  the flow a mocked spec runs, or when a merge brings UI requests the recording does not have (the `mocked` project
  reports them). Only `pnpm pw:record` writes recordings: a normal run, local or in CI, only replays the committed
  file, so a stale recording keeps failing until a new one is committed.
- **Replay** (`support/mock/`): requests are keyed by method, path, sorted query and canonical JSON body, without
  volatile values (`language`, `_noCache`, `csrfToken`, `password`, `recordTime`). Requests that only report what
  the user did (`recent-documents`, `REPORT_ONLY_PATHS`) are keyed without their body, which depends on timing.
  A key asked more times than recorded
  repeats its last response. A request with no recording gets a 404 and fails the test, except the background
  polling (alerts, process monitor).
- **Pilot**: `mocked/NAVaMockedTest` runs the NAVa flow (`support/flows/navigation.ts`, shared with the real spec).

| Pilot measure | Value |
|---|---|
| Runtime | 16.4 s (real NAVa ~20 s); ×5 in 42.7 s with 3 workers |
| Without an ERP | Passes against a UI whose ERP URL is unreachable (a real login fails there) |
| Recording | 21 s; 12 MB raw → 744 KB compacted (window metadata is most of it) |

**Classification of the specs**

| Spec | Class | Reason |
|---|---|---|
| 01-login | mockable | Page rendering and error message; keep one real login (every real spec logs in anyway). |
| ADMa, ADMb, ADMc | real backend | Create master data (ADMa logs in as the user it creates). |
| ADMd Client SR form | mockable | The bug it guards was client side (form mounted without a record). |
| ADMd tree view | mockable | Toolbar and tree rendering on recorded metadata and tree data. |
| PurchaseOrderDisplayLogic | mockable | Display logic evaluation of a new record. |
| FiltersComplete | split | Building the advanced filter is client side; that rows are filtered is server side. |
| LNKa | split | Linked-items rendering and navigation are client side; the categories come from a server handler. |
| SALa–SALd, PROa–PROe, FINb–FINi | real backend | Document processing, Classic popups, accounting, background processes. |
| crud-performance | real backend | Measures real latency. |
| rendering, stress | split | Page load, Web Vitals and 404 recovery are client side; dashboard timings and login cycles need the server. |
| PRCb | split | Grid selection and onProcess abort are client side; amounts come from the Add Payment handlers. |
| PRCf | split | The read-only evaluation is client side; the record context (auxiliary inputs, session attributes) comes from the FormInitialization. |
| PRCg | split | The check is client side; the limit and the message text come from the server's preferences and translated messages. |
| FRMa, FRMb, NAVa | mockable | Display/read-only logic and URL state on recorded metadata and records (NAVa is the pilot). |
| FRMc, SESa | real backend | Save → reload round trip; server-side session and defaults. |
| GRDp | mockable | The failure is simulated and the filter is client state. |
| SESb | split | The failures are simulated; the expired token is rejected by the real server and the login messages come from the real session flow. |
| FRMe | real backend | Selector popup records, Add Payment defaults and execution, and the transaction callout run on the server. |
| GRDa, GRDb | split | Child tab, sort and guard are client side; callout, clone, delete and cache are server side. |
| PRCh | real backend | The combined message and the completed or failed invoices come from the process handler. |
| PRCi | split | The values filled in on selection come from the selection scripts of the process metadata (`com.etendoerp.metadata.template`); the bins, reasons and created lines come from the backend. |
| PRCj | real backend | The hooks come from the `newui` files the backend serves (`/meta/ui-extensions`); the requests and the help text come from the backend. |
| PRCk | real backend | The distribution, the totals and the selected rows come from the Add Payment `newui` file the backend serves; the payment and the outstanding amounts from the backend. |
| PRCl | real backend | The selection, the totals, the reload and the payload come from the Add Payment `newui` file the backend serves and the process conversion of the UI; the payment from the backend. |
| PRCm | real backend | The validator, the new row and the totals come from the APRM `newui` file and the dictionary; the new payment plan from the backend. |
| PRCn | real backend | The message and its link come from the process handler; only the answers that open another window are simulated. |
| PRCc, PRCd, PRCe, FRMd, GRDc, GRDe, GRDl, CHARa | real backend | Report generation, Classic handler contract, attachment storage, saved views and tree moves are persisted. |
| GRDd, NAVb, NAVc | mockable | Client-side grouping, summary, shortcuts and record navigation on recorded data. |

**Recommendation.** Extend the layer only to probes of client logic (the "mockable" rows) and keep every flow that
saves, processes or depends on the session against the real backend: mocked specs complement the integration
specs, never replace them. Keep them in `playwright-automation`, where the UI is already running (~16 s per spec),
and move them to "New UI Tests" (GitHub Actions, which already builds the UI) once there are several: that job
would also need Chromium (`playwright install chromium`), the standalone server and `--project=mocked --no-deps`,
about 1–2 minutes of setup that a single spec does not pay back.

## Timing

Local full runs, test stage only (3 workers, same machine, no retries):

| Change | Run 1 | Run 2 | Run 3 | Mean |
|---|---|---|---|---|
| Before ETP-5832 (`main`) | 436 s | 412 s | 427 s | 425 s |
| `@smoke` probes (SESa excluded) | 438 s | 472 s | 448 s | 452 s (+27 s) |
| Everything: smoke probes, regression tier, mocked pilot and a drift guard (since removed) | 533 s | 532 s | 530 s | 532 s (+107 s) |

In the final runs `suite-01-base` takes ~151 s (was ~93 s); the leaf projects run side by side after
`suite-04-financial` (`suite-05-regression` ~36 s, `mocked` ~16 s); the other projects did not
change. 142 tests passed in every run, none flaky. The budget for a PR is ~2 minutes more, so the CI job still runs
everything; leaving the regression tier out of PRs would save ~36 s (see [Keeping the PR time](#keeping-the-pr-time)).

### CI and the ETC-51 changes

Jenkins builds 2227–2242 (before ETC-51), read from their archived reports: **Run Playwright Tests** took 56 min
(median, 47–78). `suite-01-base` took 24 min of wall time for 68 min of tests (the 3 workers always busy, every test
~9 times slower than locally: the pod is CPU-bound), `suite-05-regression` 12 min, the rest 3–7 min each. A login
took 14.3 s per test, half of it in the profile menu; 9 attempts hung until the test timeout (6 of them on the
profile menu click) and passed on the retry in ~20 s; PREFa, CHARa, FRMk, the mocked NAVa and GRDl failed their first
attempt in most builds.

ETC-51 skips the profile menu when the login already landed there, bounds a stuck step to 60 s, records video and
trace from the first retry in CI, starts PROe and FINe with their group, splits PREFa, runs the independent tests of
the longest `suite-01-base` files in parallel and fixes the waits behind the CHARa, FRMk and SALa failures. Measured
locally on a database installed from scratch, with `CI=1` (2 retries), same machine and database for both:

| Project | `main` | ETC-51 |
|---|---|---|
| `suite-00-performance` | 0.96 min | 0.43 min |
| `suite-01-base` (wall / tests) | 6.0 / 17.7 min | 3.7 / 11.1 min |
| `suite-02-sales` | 37 min: SALa hung 12 min in each of its 3 attempts | 0.8 min |
| Whole run | stopped after Sales (68 tests did not run) | 9.4 min, 285 passed, 1 flaky |

The CI figures after the change are measured on the first Jenkins builds of the branch.

## Keeping the PR time

Apply in order, and stop as soon as the budget is met. Every pipeline change must stay backward compatible
(branches without the new files keep running the whole suite).

1. **Tiers**: PRs run `--grep-invert @regression`, pushes to develop/main run everything. It works because
   `suite-05-regression` is a leaf; a tag inside a dependency project cannot be filtered out.
2. **Change-based selection**: a versioned map of path globs to area tags, diffed against the target branch
   (clones are shallow: fetch the base first); shared code (stores, contexts, api-client, `e2e/support`) runs
   everything.
3. **Balance the projects**: split specs much longer than the rest of their project. Done in ETC-51: PROe and
   FINe start with their group, PREFa is three files, independent tests of the longest `suite-01-base` files run in
   parallel.
4. **Cache the environment**: installing the ERP costs more than the whole test stage; a prebuilt database and
   compiled ERP per core version would save more than every new spec costs (infrastructure work).

## When the Playwright check fails

| Symptom in the report | Cause | Fix |
|---|---|---|
| `support-unit` › `spec tags`: "must have exactly one tier/area tag" | A spec under `smoke/` or `regression/` misses the tags of its folder (or has two) | Put `@smoke`/`@regression` and, in a probe folder, its area tag in the `describe` title ([Tiers and tags](#tiers-and-tags)) |
| `mocked` › "requests without a recording: run pnpm pw:record" | The UI sends a request the recordings do not have: the flow of a mocked spec changed, or a new volatile value (a timestamp) is in the request | First check each listed request is intended: an unexpected one (a duplicate, a lost parameter) can be a bug that recording again would hide. A changed flow: `pnpm pw:record` and commit `e2e/mocked/recordings/<spec>.har.gz`. A volatile value: add its key to `VOLATILE_KEYS` (`support/mock/normalize.ts`). A request that only reports what the user did and whose whole body depends on timing: add its path to `REPORT_ONLY_PATHS` |

**Metadata PRs.** The CI job clones `com.etendoerp.metadata` from the branch with the same name as the UI branch, or
else from one with the same task key (then the base branch). A metadata change that alters a recorded response
does not fail any check: the mocked specs keep answering with the old response. Regenerate the recordings locally
with that metadata branch deployed (backend running, UI on `:3000`) and commit them to the UI branch of the task.

## Known issues

Found by the probes, reported for their own issues (not fixed in ETP-5832):

- **Funds Transfer**: Execute stays enabled with mandatory parameters empty (Deposit To, GL Item, Deposit Amount)
  and the backend answers "An unknown error has occurred"; Classic disables DONE. `isMandatoryParameterMissing`
  treats a parameter absent from the form values as set (`requireActualValue` mode exists but is not used there).
- **Funds Transfer**: "Multiple Rate By" is shown on open with Currency To empty: its display logic
  `@c_currency_to_id@!undefined` is true for `""`; Classic hides it.

Minor differences with Classic, not fixed:

- The first click on the column a grid is sorted by by default (Line No.) does nothing; a second click sorts.
- Escape inside a form input does not trigger the unsaved-changes guard (closing the window does).
- The breadcrumb "Go back" depends on the focused tab (from a level-0 grid it closes the window).
- The "Add Note" modal stays open, cleared, after a note is added.
- `Alt+Shift+N` does not unselect the row selected by clicking it (the current record).
- The saved views menu stays open after saving a view or changing the default.

## Production changes made for the suite

Only `data-testid` attributes, plus two application fixes found while unblocking the skipped specs:

- Test IDs: `login-submit-button`, `profile-menu-button`, `profile-save-button`, `profile-logout-button`,
  `drawer-toggle-button`, `process-modal`, `process-modal-title`, `process-modal-close-button`,
  `process-modal-execute-button[-<value>]`, `legacy-process-modal-title`, `ProcessMenuItem__<process id>` (all
  process menu entries shared one hash ID), `LinkedItem__<record id>`, `Tab__<AD_Tab_ID>`.
- `useDatasource` sends the latest params on every request. With a `refetchKey` the request body used to stay
  pinned to the first fetch, so a Pick & Execute script refetching its grid after a parameter change (Add
  Payment's Transaction Type) resent the old value. Classic P&E grids add the parameter values on every request.
- `WindowReferenceGrid` makes delivered rows its read store before notifying `dataArrived`/`onGridLoad`. A script
  that edits rows on load (Add Payment distributing an actual payment) otherwise wrote the previous rows back over
  a filtered refetch. Classic fires `dataArrived` once the grid holds the new data.

Fixes for bugs the ETP-5832 probes found (each with unit tests):

- **Datasource response cache** (`api-client/src/api/datasource.ts`, 30 s): saving or deleting never evicted it, so
  reopening a window or applying the same filter again showed deleted rows. `useDeleteRecord`, `useFormAction` and
  `saveRecord` now call `datasource.clearCacheForEntity` after a successful write, as the class comment intended.
- **Session warehouses** (`com.etendoerp.metadata`, `SessionBuilder`): warehouses and the organization tree were
  resolved for the client of the user's first role only, so a user with roles in several clients (admin: F&B, QA
  Testing, System) was offered another client's warehouses. They are resolved per client of each role.
- **"Save as default"** (profile modal): the box stayed ticked after a change that used it, so the next profile
  change was also saved as the user's default. `useSaveAsDefault` unticks it once a change is applied (Classic
  reloads the application after every profile change).

## Configuration

- Local run: new UI on `http://localhost:3000` (`PLAYWRIGHT_BASE_URL` to change it) built from the branch under
  test, Etendo Classic with the QA_Testing sample data and without extra modules (some process layouts change
  with other dependencies). Credentials `admin`/`admin`.
- Environment variables (all optional): `PLAYWRIGHT_BASE_URL` (new UI), `PLAYWRIGHT_IFRAME_URL` (Classic host),
  `PLAYWRIGHT_USER`, `PLAYWRIGHT_PASSWORD`. The former `CYPRESS_*` names are still read as fallbacks.
- CI: `com.etendoerp.jenkins.pipelines/playwright-automation/Jenkinsfile`. The static checks stage runs a script
  only when the branch's `playwright-tests/package.json` defines it, so older branches keep working.

## Differences with the former Cypress suite / Classic

- The three smoke flows skipped since the Cypress migration now run:
  - **SALa** (order → shipment → invoice → post): Classic's "Create Lines From" of a Goods Shipment needs the
    storage bin id, not only its search key; the spec sets both, as the selector popup does.
  - **PROb** (advance payment): needed the `useDatasource` fix above to list orders in Add Details.
  - **PROe** (landed cost): "Raw material A" requires a serial number. As in Classic, the order line does not ask
    for it (the product callout clears the attribute set its display logic reads) and the receipt line does, so
    the spec sets it there before completing the receipt. The sample data only schedules the "Costing Background
    process" for another client, so the spec runs it for QA Testing (reusing the request when it exists) and waits
    for a successful run in its Process Monitor before processing the Landed Cost.

## Main files

| File | Role |
|---|---|
| `playwright-tests/playwright.config.ts` | Projects, timeouts, retries, reporters |
| `playwright-tests/e2e/support/fixtures/index.ts` | `test`/`expect`, `app`/`data`/`session` fixtures |
| `playwright-tests/e2e/support/components/` | UI components |
| `playwright-tests/e2e/support/registry/` | Windows, tabs, sample data, field ids |
| `playwright-tests/scripts/check-e2e.mjs` | Ratchet (`pnpm check:e2e`) |
| `playwright-tests/reporters/flaky-summary.mjs` | Flaky test summary |
| `playwright-tests/e2e/support/tags.ts` | Tier and area tags, rules checked by `support/__tests__/tags.spec.ts` |
| `playwright-tests/e2e/support/api/ApiData.ts` | `api` fixture: records created and deleted through the datasource |
| `playwright-tests/e2e/support/processOverrides.ts`, `network.ts` | Process definition and field overrides in the metadata; blocked requests |
| `playwright-tests/e2e/support/flows/` | Flows shared by several specs (navigation, own records) |
| `playwright-tests/e2e/support/mock/` | Request keys, replay, mocked fixture |
| `playwright-tests/scripts/sanitize-har.mjs`, `compact-har.mjs` | Recording post-processing (`pnpm pw:record`) |
| `playwright-tests/e2e/smoke/08_Process` … `12_Session`, `e2e/regression/` | Feature probes |
| `playwright-tests/e2e/mocked/` | Mocked-backend pilot and its recordings |
| `playwright-tests/MIGRATION_REPORT.md` | Cypress migration notes and status of the formerly skipped specs (the Cypress suite was removed in ETP-5798; see the git history) |
