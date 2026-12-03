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

It runs every `newui` file on a recording `OB` (free names such as `BigDecimal` or `callAction` are stubs) and, for
each process in the dictionary, verifies that every hook with code resolves on the `OB` the files leave (so a later
write that replaces a namespace is caught), by the name the New UI binds, to a function whose source is that code (ignoring indentation and blank lines), that the module scope appears in a file,
and that no name is defined by more than one module. `sharedProcesses` only need their names to resolve.

## Rules of the ETC-86 migration (`migration.config.json`)

| Rule | Entries |
|---|---|
| `registryHooks` | Select Invoices and Orders onLoad, Match Statement onGridLoad, RFC/RTV onGridLoad ×2, Generate Bank Payment onProcess |
| `removedHooks` | Process Orders onProcess (the generic execution covers it) |
| `addedHooks` | Process Shipment onLoad (never published; from its migration report) and Generate Bank Payment onProcess (removed from the PSD2 module data in 2.3.x by an export; taken from the version before) |
| `patchedHooks` | Process Orders onLoad: the Defaults handler is fixed to `ProcessOrdersDefaults`, as Classic, because Create Inverse document for Order shares the name and its class has no Defaults handler |
| `sharedProcesses` | Create Inverse document for Invoice and for Order: they bind the `com.smf.jobs.defaults` names |
| `locations` | RFC/RTV (its only Classic name, `OB.RM.onLoad`, does not exist), Valued Stock Report (keeps the pilot file name) |

## Main files

- `packages/MainUI/utils/processes/definition/migration/`: `configScript.ts` (reading), `moduleFiles.ts` (collection,
  shared names, rendering), `classicLocation.ts` (placement), `equivalence.ts` (check), with unit tests.
- `packages/MainUI/utils/processes/definition/registryNames.ts`: names shared with the hook binding.
- `scripts/ui-extensions/`: `migrate.cjs`, `migrate-cli.ts`, `migration.config.json`, `dictionary.sql`,
  `unpublished/` (code of the added hooks, kept as text so no formatter touches it).
