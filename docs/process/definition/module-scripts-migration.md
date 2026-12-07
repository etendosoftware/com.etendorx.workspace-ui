# Migrating Process JavaScript to Module Files: Generator and Equivalence Check

Tooling used to move the New UI JavaScript of the Defined Processes from the `EM_ETMETA_*` fields (delivered by
`com.etendoerp.metadata.template`) to files of the module that owns each process
([module-scripts.md](./module-scripts.md)). It is a developer tool: nothing here runs in the application.

## Commands

Run from the client repository, with the ERP sources next to it:

```bash
# Dictionary of the processes in scope (read-only query)
psql -At -d <database> -f scripts/ui-extensions/dictionary.sql > /tmp/dictionary.json

# Print the files of every module (or one, with --module <javaPackage>); --write writes them and their manifest
node scripts/ui-extensions/migrate.cjs generate --erp ../erp --dictionary /tmp/dictionary.json [--module <pkg>] [--write]

# Equivalence check over every newui file installed under the ERP
node scripts/ui-extensions/migrate.cjs check --erp ../erp --dictionary /tmp/dictionary.json

# SmartClient-only code left in the newui files (or the same rules as ESLint selectors)
node scripts/ui-extensions/migrate.cjs lint --erp ../erp [--module <javaPackage>] [--print-eslint]

# Classic script API the modules' JavaScript uses that the New UI does not offer yet, the most used first
node scripts/ui-extensions/migrate.cjs inventory --erp ../erp [--web <deployed web folder>] [--json]
```

`migrate.cjs` compiles the TypeScript sources on the fly (ts-node, CommonJS), because the packages are
`"type": "module"`.

## What `generate` does

- Reads the code from the template configuration script at `templateRef` (git, so the local branch may already have
  the entries removed), after the module source data listed in `moduleData` (the template wins, as in the database).
- Places every hook with code under its Classic function name; a hook without Classic name only by a
  `registryHooks` rule (`OB.NewUI.processes|parameters["<id>"].<hook>`). Anything else is reported as a problem.
- Groups the processes by the Classic file that defines their names (the owner module's files first), and names the
  New UI file after it. `locations` places processes whose names no Classic file defines.
- Keeps the code **verbatim**: never reformatted nor re-indented (multi-line template literals stay intact).
- Wraps every hook placed under a **Classic name** as `OB.X.fn = OB.NewUI.newUiSignature(<code>);`: the code was
  written for the New UI arguments, and the marker keeps them although the name is bound with the Classic convention
  ([module-scripts.md › Calling conventions](./module-scripts.md#calling-conventions)). Hooks registered by
  identifier get the New UI arguments anyway and are not wrapped.
- A process with a module scope (`EM_ETMETA_PAYSCRIPT_LOGIC` that is not a PayScript DSL) goes in its own
  `(() => { …scope…; …hooks… })();`, so its helpers are visible to its hooks and never collide with another process.
  The scope runs first, without its final `return { … }` (it only exported the helpers to the field mechanism): a
  scope may replace the namespace the hooks are registered on (Add Payment ends with `OB.APRM.AddPayment = AP`).
- One definition per name: several parameters or processes binding the same name share it. When parameter change
  hooks of one process bind a name with different code (Classic told them apart inside the one function), the name
  dispatches by `item.paramId` to each code.
- Core's own files go to `org.openbravo.client.application`: the build minifies core's `web/` folder with an ES5-only
  compressor.

## What `check` verifies

It runs every `newui` file on a recording `OB` (free names such as `BigDecimal` or `callAction` are stubs, and
`OB.NewUI.newUiSignature` is the real marker) and, for each process in the dictionary, verifies that every hook with
code resolves on the `OB` the files leave (so a later write that replaces a namespace is caught), by the name the New
UI binds, to a function whose source is that code after the rules below (ignoring indentation and blank lines), that
the module scope appears in a file, and that no name is defined by more than one module. `sharedProcesses` only need
their names to resolve.

## Rules (`migration.config.json`)

Every change to the code the generator moves is a rule with its `reason`, so the regeneration is reproducible and
`check` keeps validating every file:

| Rule | What it does |
|---|---|
| `registryHooks` | places a hook without Classic name under `OB.NewUI.processes["<id>"]` or `OB.NewUI.parameters["<id>"]` |
| `removedHooks` | leaves a hook out (the platform or a dictionary function now covers it) |
| `addedHooks` | adds code the template does not have, read from a text file: `unpublished/` for code that was never published, `updated/` for code updated or written for the New UI (kept as text so no formatter touches it). With `kind: "moduleScope"` the file supplies the module scope of the process |
| `patchedHooks` | replaces a text of a hook's code, or of the module scope (`kind: "moduleScope"`). Several entries of one hook apply in order; an entry whose text is not found makes the generation fail, so a template change never goes unnoticed |
| `sharedProcesses` | processes that bind the names of another process, so they only need them to resolve |
| `locations` | the file of a process whose names no Classic file defines |

The rules of the ETC-86 migration:

| Process | Rules |
|---|---|
| Select Invoices and Orders, Match Statement | onLoad / onGridLoad by identifier (no Classic name) |
| Generate Bank Payment | onProcess by identifier; onProcess and onLoad brought up to the Classic file (payment message on open, centered bank window, success message, refresh when the bank window closes) in `updated/` |
| Process Orders | onProcess removed (the generic execution covers it); onLoad patched: the Defaults handler is fixed to `ProcessOrdersDefaults`, as Classic, because Create Inverse document for Order shares the name and its class has no Defaults handler |
| Process Shipment | onLoad added from `unpublished/` (never published; from its migration report) |
| Etendo Payment Execution | `item.name` compared with the column names (`received_in`, `paid_out`), as Classic |
| Add Transaction | Deposit and Withdrawal share one Classic function (`item.name` tells them apart), from `updated/` |
| RFC/RTV Pick and Edit Lines | the onGridLoad registrations removed; the module scope defines the dictionary names of the validators and the selection function (`OB.RM.RMOrderQtyValidate`, `OB.RM.RMReturnedUOMValidate`, `OB.RM.RMOrderSelectionChange`) |
| Match Statement | the selection subscription removed from onGridLoad; the module scope (from `updated/`) defines the tab's selection function `OB.APRM.MatchStatement.selectionChanged` |
| Add Payment | Classic #1131 (the header amount is kept) and #866 (the amount is distributed over every page of a paginated grid, asking for the next page with `grid.data.getRange`) |
| Create Inverse document for Invoice and for Order | `sharedProcesses`: they bind the `com.smf.jobs.defaults` names |
| RFC/RTV, Valued Stock Report | `locations`: RFC/RTV's only Classic name, `OB.RM.onLoad`, does not exist; Valued Stock Report keeps the pilot file name |

## Migration skill for AI assistants

`scripts/ui-extensions/skill/migrate-classic-js-to-new-ui/SKILL.md` is the source of the migration skill published with
the public guide "How to migrate Classic JavaScript code" (docs repository,
`docs/assets/user-guide/newui/how-to-guides/migrate-classic-js-to-new-ui-skill.zip`). It turns a Classic Defined
Process file into a module file following [module-scripts.md](./module-scripts.md). Keep it aligned with that page and
with `supportedApis.ts` when the script API changes, then rebuild the zip from the `skill/` folder:

```bash
cd scripts/ui-extensions/skill && zip -r migrate-classic-js-to-new-ui-skill.zip migrate-classic-js-to-new-ui
```

## Main files

- `packages/MainUI/utils/processes/definition/migration/`: `configScript.ts` (reading), `moduleFiles.ts` (collection,
  shared names, patches, rendering), `classicLocation.ts` (placement), `equivalence.ts` (check), `apiUsage.ts`
  (lint and ESLint rules), `supportedApis.ts` (the API the New UI offers, kept equal to the live proxies by a test),
  `apiInventory.ts` (inventory), with unit tests.
- `packages/MainUI/utils/processes/definition/registryNames.ts`: names shared with the hook binding.
- `scripts/ui-extensions/`: `migrate.cjs`, `migrate-cli.ts`, `migration.config.json`, `dictionary.sql`,
  `unpublished/` and `updated/` (code of the added hooks, kept as text so no formatter touches it), `skill/` (the
  migration skill for AI assistants).
