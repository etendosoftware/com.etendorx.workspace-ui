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
# SmartClient-only code left in the newui files (or the same rules as ESLint selectors)
node scripts/ui-extensions/migrate.cjs lint --erp ../erp [--module <javaPackage>] [--print-eslint]

# Classic script API the modules' JavaScript uses that the New UI does not offer yet, the most used first
node scripts/ui-extensions/migrate.cjs inventory --erp ../erp [--web <deployed web folder>] [--json]
```

`migrate.cjs` compiles the TypeScript sources on the fly (ts-node, CommonJS), because the packages are
`"type": "module"`.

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
published with the public guide "How to migrate Classic JavaScript code" (docs repository,
`docs/assets/user-guide/newui/how-to-guides/migrate-classic-js-to-new-ui-skill.zip`).

Given a Classic Defined Process file, the skill:

1. lists what the code does to the interface;
2. writes the adapted module file, following [module-scripts.md](./module-scripts.md);
3. returns a manual test checklist compared with Classic.

When the script API changes, keep the skill aligned with that page and with `supportedApis.ts`, then rebuild the zip
from the `skill/` folder:

```bash
cd scripts/ui-extensions/skill && zip -r migrate-classic-js-to-new-ui-skill.zip migrate-classic-js-to-new-ui
```

## History

The first 32 processes delivered in module files (ETC-86) had their New UI code in the `EM_ETMETA_*` fields of
`com.etendoerp.metadata.template`. A generator moved that code to the module files, with an equivalence check and a
rule file for each adaptation.

Once the files were in place, the generator was retired. Those files are now maintained like any other customization:
edited directly, next to their Classic counterpart.

## Main files

- `packages/MainUI/utils/processes/definition/migration/`, with unit tests:
  - `apiUsage.ts`: lint and ESLint rules;
  - `apiInventory.ts`: inventory;
  - `supportedApis.ts`: the API the New UI offers;
  - `sources.ts`: the file types the tooling reads.
- `scripts/ui-extensions/`:
  - `migrate.cjs` and `migrate-cli.ts`;
  - `skill/`: the migration skill for AI assistants.
