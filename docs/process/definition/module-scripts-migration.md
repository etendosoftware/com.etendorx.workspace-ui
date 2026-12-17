# Adapting Classic Process JavaScript to Module Files: Tooling

Tooling that helps adapt the Classic (SmartClient) JavaScript of the Defined Processes to New UI module files
([module-scripts.md](./module-scripts.md)). It is a developer tool: nothing here runs in the application.

Each customization ends up with **two files** in its module: the Classic one (`web/<javaPackage>/js/…`), which Classic
keeps loading unchanged, and the adapted New UI one (`web/<javaPackage>/newui/…`). The New UI file is **adapted**, not
copied: it reproduces what the Classic code does to the interface with the API the New UI offers. The `newui` files
are the source and are edited directly.

## Commands

Run them from the client repository, with the ERP sources next to it:

```bash
# Processes whose classic UI functions no newui file defines yet, the simplest first
node scripts/ui-extensions/migrate.cjs pending --erp ../erp [--module <javaPackage>] [--json]

# SmartClient-only code left in the newui files (or the same rules as ESLint selectors)
node scripts/ui-extensions/migrate.cjs lint --erp ../erp [--module <javaPackage>] [--print-eslint]

# Classic script API the modules' JavaScript uses that the New UI does not offer yet, the most used first
node scripts/ui-extensions/migrate.cjs inventory --erp ../erp [--web <deployed web folder>] [--json]
```

`migrate.cjs` compiles the TypeScript sources on the fly (ts-node, CommonJS), because the packages are
`"type": "module"`.

### The published check

Module developers usually run the New UI from its image and do not have this repository. For them the same tool is
published as `newui-check.cjs`, a single file that only needs Node.js, with the public guide. Build it, and the zip of
the [migration skill](#migration-skill-for-ai-assistants) that also carries it, with:

```bash
pnpm build:migration-kit ../../docs/docs/assets/developer-guide/new-ui/how-to-guides   # any output folder
pnpm test:migration-kit
```

The file holds the list of the API the New UI offers (`supportedApis.ts`): **build and publish it again with every
release**.

## `pending`

Answers where to start in an installation with its own customizations.

- **What it compares.** The JavaScript functions the Application Dictionary names for Defined Processes (process hooks,
  manual handlers, parameter functions, and the selection, new-row, remove, validator and change functions of the grid
  windows) against the functions the `newui` files define.
- **Where it reads.** The dictionary every module exports (`src-db/database/sourcedata/*.xml`), source and JAR modules.
  It never connects to the database, so a change that was not exported is not seen.
- **The estimate.** It takes the classic UI function with the helpers of its file it reaches, and groups the process by
  the heaviest of its functions: `DIRECT`, `REWRITE` (SmartClient methods), `COMPONENT` (SmartClient classes or a popup
  built with the DOM) or `REVIEW` (members that are not in `supportedApis.ts`). Properties the scripts set themselves
  and `OB.Styles.*` are ignored.
- **Reported apart.** Names no file defines (`NOT FOUND`) and functions of windows that are not a grid parameter
  (`WINDOWS`).

**Known limits:** it is a static scan by names. A helper defined in another file is not followed, and a variable called
`item` or `view` that holds other data may appear under `REVIEW`.

## `lint`

Reads every module that has a `newui/manifest.json` and reports, file and line, the SmartClient-only code left in its
files.

What it reports:

- SmartClient array and string methods (`a.add`, `a.contains`, `a.find('id', x)`, …): they throw, or silently return
  `undefined`, on native values.
- `isc` members the New UI does not offer.

Each rule names the native replacement. `--print-eslint` prints the same rules as ESLint `no-restricted-syntax`
selectors, for the `newui` override of a module's ESLint configuration.

**Known limit:** it does not report `.add(` calls, because they cannot be told apart from `BigDecimal.add`.

## `inventory`

Scans the Classic JavaScript of the installed modules, or with `--web` of a deployed context (JAR modules included).
It lists the members of `view`, `form`, `item`, `grid`, `isc` and the `OB.*` paths that the code reaches and the New
UI does not offer yet, the most used first, with where they are used.

This tells which parts of the API to add first. The list of what the New UI offers is `supportedApis.ts`; a test keeps
it equal to the live proxies.

## Migration skill for AI assistants

`scripts/ui-extensions/skill/migrate-classic-js-to-new-ui/SKILL.md` is the source of the migration skill. It is
published with the public migration guide (docs repository, `docs/assets/developer-guide/new-ui/how-to-guides/`).

Given a Classic Defined Process file, the skill:

1. lists what the code does to the interface;
2. writes the adapted module file, following [module-scripts.md](./module-scripts.md);
3. returns a manual test checklist compared with Classic.

When the script API changes, keep the skill aligned with that page and with `supportedApis.ts`, then rebuild the
zip with `pnpm build:migration-kit` ([above](#the-published-check)).

## History

Before ETC-86 the New UI code of the processes was pasted into `EM_ETMETA_*` dictionary fields and delivered by
`com.etendoerp.metadata.template`. A generator moved it to the module files, with an equivalence check, and was then
retired. The fields were removed too. The module files are maintained like any other customization: edited directly,
next to their Classic counterpart.

## Main files

- `packages/MainUI/utils/processes/definition/migration/`, with unit tests:
  - `apiUsage.ts`: lint and ESLint rules;
  - `apiInventory.ts`: inventory;
  - `pendingMigrations.ts`: processes to migrate;
  - `supportedApis.ts`: the API the New UI offers;
  - `sources.ts`: the file types the tooling reads.
- `scripts/ui-extensions/`:
  - `migrate.cjs` and `migrate-cli.ts`;
  - `build-migration-kit.mjs`: builds the published check and the skill zip;
  - `skill/`: the migration skill for AI assistants.
