/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

/**
 * Migration of the New UI process JavaScript to module files (`web/<javaPackage>/newui/`).
 *
 *   node scripts/ui-extensions/migrate.cjs generate --erp <erp root> --dictionary <dictionary.json> [--module <javaPackage>] [--write]
 *   node scripts/ui-extensions/migrate.cjs check --erp <erp root> --dictionary <dictionary.json>
 *   node scripts/ui-extensions/migrate.cjs lint --erp <erp root> [--module <javaPackage>] [--print-eslint]
 *   node scripts/ui-extensions/migrate.cjs inventory --erp <erp root> [--web <deployed web folder>] [--json]
 *
 * `generate` prints (or, with --write, writes) the files of every module, or of one module. `check` loads every
 * `newui` file of the installation and verifies that each hook with code in its column resolves to that same code.
 * The dictionary comes from `dictionary.sql`; the rules (hooks by identifier, removed, never published or patched
 * hooks, shared names, placements) from `migration.config.json`. `lint` reports the SmartClient-only code of the `newui`
 * files (or, with --print-eslint, prints the same rules as ESLint selectors). `inventory` lists the Classic script
 * API the modules' JavaScript uses that the New UI does not offer yet, the most used first (with --web, the modules of
 * a deployed context, JAR modules included). See
 * docs/process/definition/module-scripts-migration.md.
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
  type ClassicFile,
  type FileLocation,
  locateProcess,
} from "../../packages/MainUI/utils/processes/definition/migration/classicLocation";
import {
  HOOK_COLUMNS,
  mergeValues,
  PAYSCRIPT_COLUMN,
  parseConfigScript,
  parseSourceData,
} from "../../packages/MainUI/utils/processes/definition/migration/configScript";
import {
  inventoryMissingApis,
  renderInventory,
} from "../../packages/MainUI/utils/processes/definition/migration/apiInventory";
import {
  eslintRestrictedSyntax,
  lintModuleSource,
} from "../../packages/MainUI/utils/processes/definition/migration/apiUsage";
import {
  checkEquivalence,
  type ModuleSource,
} from "../../packages/MainUI/utils/processes/definition/migration/equivalence";
import {
  collectProcessMigration,
  dedupeSharedNames,
  type DictionaryProcess,
  type MigrationRules,
  type ProcessMigration,
  renderManifest,
  renderModuleFile,
} from "../../packages/MainUI/utils/processes/definition/migration/moduleFiles";

interface MigrationConfig extends Omit<MigrationRules, "addedHooks"> {
  /** Git reference of the template whose configuration script holds the code. */
  templateRef: string;
  /** Source data files of modules that also carry New UI code, relative to the ERP root (applied before the template). */
  moduleData: string[];
  /**
   * Hooks whose code comes from a file (relative to this folder) instead of the column: `unpublished/` holds code never
   * published, `updated/` code updated for the New UI, each with its reason.
   */
  addedHooks: Array<{
    recordId: string;
    kind: MigrationRules["addedHooks"][number]["kind"];
    file: string;
    reason?: string;
  }>;
  /** Processes that bind names implemented by another module: no code of their own is generated. */
  sharedProcesses: string[];
  /** Placement of processes whose Classic names no Classic file defines. */
  locations: Record<string, FileLocation & { file: string }>;
}

const CORE_PACKAGE = "org.openbravo";
/**
 * Module that holds the New UI files of core: the build minifies core's own web folder with a compressor that only
 * understands ES5, so its files would break the build and lose their source.
 */
const CORE_NEWUI_PACKAGE = "org.openbravo.client.application";
const TEMPLATE_FOLDER = "modules/com.etendoerp.metadata.template";
const CONFIG_SCRIPT = "src-db/database/configScript.xml";
const NEWUI = "newui";
const MANIFEST = "manifest.json";
const JS = ".js";
const MODULE_FOLDERS = ["modules_core", "modules", "build/etendo/modules"];

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function required(name: string): string {
  const value = argument(name);
  if (!value) {
    throw new Error(`--${name} is required`);
  }
  return value;
}

/** The folder of a module: the first of the module folders that has it (source modules before JAR modules). */
function moduleFolder(erp: string, javaPackage: string): string {
  if (javaPackage === CORE_PACKAGE) {
    return erp;
  }
  const folder = MODULE_FOLDERS.map((parent) => join(erp, parent, javaPackage)).find((candidate) =>
    existsSync(candidate)
  );
  if (!folder) {
    throw new Error(`module ${javaPackage} not found under ${MODULE_FOLDERS.join(", ")}`);
  }
  return folder;
}

/** The web folder of a module, where its Classic files live; core keeps them in `web/js`. */
function webFolder(erp: string, javaPackage: string): string {
  return javaPackage === CORE_PACKAGE ? join(erp, "web") : join(moduleFolder(erp, javaPackage), "web", javaPackage);
}

/** The module that delivers the New UI files of a module: itself, except core (see CORE_NEWUI_PACKAGE). */
function newuiPackage(javaPackage: string): string {
  return javaPackage === CORE_PACKAGE ? CORE_NEWUI_PACKAGE : javaPackage;
}

/** The `newui` folder of a module, as `/meta/ui-extensions` reads it: `web/<javaPackage>/newui`. */
function newuiFolder(erp: string, javaPackage: string): string {
  const delivering = newuiPackage(javaPackage);
  return join(moduleFolder(erp, delivering), "web", delivering, NEWUI);
}

function listFiles(folder: string, accept: (path: string) => boolean, depth: number): string[] {
  if (!existsSync(folder) || depth < 0) {
    return [];
  }
  return readdirSync(folder).flatMap((entry) => {
    const path = join(folder, entry);
    if (statSync(path).isDirectory()) {
      return entry === NEWUI ? [] : listFiles(path, accept, depth - 1);
    }
    return accept(path) ? [path] : [];
  });
}

/** Every module of the installation: core first, then source modules before JAR modules, by name. */
function installedPackages(erp: string): string[] {
  const packages = [CORE_PACKAGE];
  for (const parent of MODULE_FOLDERS) {
    const folder = join(erp, parent);
    for (const javaPackage of existsSync(folder) ? readdirSync(folder).sort() : []) {
      if (!packages.includes(javaPackage)) {
        packages.push(javaPackage);
      }
    }
  }
  return packages;
}

/** The Classic JavaScript files of every module (a process may bind names another module implements). */
function classicFiles(erp: string): ClassicFile[] {
  return installedPackages(erp).flatMap((javaPackage) => {
    const web = webFolder(erp, javaPackage);
    // Core keeps its own Classic files in web/js; deeper folders are third-party libraries.
    const root = javaPackage === CORE_PACKAGE ? join(web, "js") : web;
    const depth = javaPackage === CORE_PACKAGE ? 0 : 6;
    return listFiles(root, (path) => path.endsWith(JS), depth).map((path) => ({
      module: javaPackage,
      path: relative(web, path),
      content: readFileSync(path, "utf8"),
    }));
  });
}

function loadConfig(): MigrationConfig {
  return JSON.parse(readFileSync(join(__dirname, "migration.config.json"), "utf8")) as MigrationConfig;
}

function loadRules(config: MigrationConfig): MigrationRules {
  return {
    registryHooks: config.registryHooks,
    removedHooks: config.removedHooks,
    patchedHooks: config.patchedHooks,
    addedHooks: config.addedHooks.map((hook) => ({
      recordId: hook.recordId,
      kind: hook.kind,
      code: readFileSync(join(__dirname, hook.file), "utf8"),
    })),
  };
}

/** The column values in the order the database applies them: module data first, then the template. */
function loadValues(erp: string, config: MigrationConfig): Map<string, string> {
  const columns = new Set([...Object.keys(HOOK_COLUMNS), PAYSCRIPT_COLUMN]);
  const template = execFileSync(
    "git",
    ["-C", join(erp, TEMPLATE_FOLDER), "show", `${config.templateRef}:./${CONFIG_SCRIPT}`],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
  const moduleData = config.moduleData.map((file) => parseSourceData(readFileSync(join(erp, file), "utf8"), columns));
  return mergeValues(...moduleData, parseConfigScript(template, columns));
}

function loadMigrations(erp: string, config: MigrationConfig): ProcessMigration[] {
  const dictionary = JSON.parse(readFileSync(resolve(required("dictionary")), "utf8")) as DictionaryProcess[];
  const values = loadValues(erp, config);
  const rules = loadRules(config);
  return dictionary.map((process) => collectProcessMigration(process, values, rules));
}

/** The processes whose code goes to module files, with one definition per name. */
function ownedMigrations(config: MigrationConfig, migrations: ProcessMigration[]): ProcessMigration[] {
  return dedupeSharedNames(migrations.filter((migration) => !config.sharedProcesses.includes(migration.process.id)));
}

interface PlannedFile {
  module: string;
  file: string;
  classicPath?: string;
  migrations: ProcessMigration[];
}

/** Groups the processes by destination file: the Classic file name, or the configured location. */
function planFiles(erp: string, config: MigrationConfig, migrations: ProcessMigration[]): PlannedFile[] {
  const classic = classicFiles(erp);
  const planned = new Map<string, PlannedFile>();
  for (const migration of migrations) {
    // A process with only a module scope still has a file: the scope may register functions by their names.
    if (migration.hooks.length === 0 && !migration.moduleScope) {
      continue;
    }
    const configured = config.locations[migration.process.id];
    const location = configured ?? locateProcess(migration, classic);
    const file = configured?.file ?? (location.classicPath ? basename(location.classicPath) : "");
    if (!file) {
      migration.problems.push(`no Classic file defines its names: add it to "locations"`);
      continue;
    }
    const key = `${location.module}/${file}`;
    const entry = planned.get(key) ?? {
      module: location.module,
      file,
      classicPath: location.classicPath,
      migrations: [],
    };
    entry.migrations.push(migration);
    planned.set(key, entry);
  }
  return [...planned.values()];
}

function counterpart(erp: string, plan: PlannedFile): string | undefined {
  if (!plan.classicPath) {
    return undefined;
  }
  const newui = newuiFolder(erp, plan.module);
  return relative(newui, join(webFolder(erp, plan.module), plan.classicPath));
}

function writePlannedFiles(erp: string, plans: PlannedFile[]): void {
  const byModule = new Map<string, string[]>();
  for (const plan of plans) {
    const folder = newuiFolder(erp, plan.module);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, plan.file), renderModuleFile(plan.migrations, counterpart(erp, plan)));
    const delivering = newuiPackage(plan.module);
    byModule.set(delivering, [...(byModule.get(delivering) ?? []), plan.file]);
  }
  for (const [module, files] of byModule) {
    const manifest = join(newuiFolder(erp, module), MANIFEST);
    const existing: string[] = existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")).files : [];
    writeFileSync(manifest, renderManifest([...new Set([...existing, ...files])]));
  }
}

function reportProblems(migrations: ProcessMigration[]): void {
  for (const migration of migrations) {
    for (const problem of migration.problems) {
      console.warn(`[problem] ${migration.process.name}: ${problem}`);
    }
  }
}

function generate(erp: string, config: MigrationConfig): void {
  const only = argument("module");
  const migrations = ownedMigrations(config, loadMigrations(erp, config));
  const plans = planFiles(erp, config, migrations).filter((plan) => !only || plan.module === only);
  if (process.argv.includes("--write")) {
    writePlannedFiles(erp, plans);
  } else {
    for (const plan of plans) {
      console.log(
        `===== ${newuiPackage(plan.module)}/${NEWUI}/${plan.file}\n${renderModuleFile(plan.migrations, counterpart(erp, plan))}`
      );
    }
  }
  reportProblems(migrations);
}

/** Every module of the installation that delivers `newui` files, in {@link installedPackages} order. */
function installedSources(erp: string): ModuleSource[] {
  return installedPackages(erp)
    .filter((javaPackage) => javaPackage !== CORE_PACKAGE)
    .flatMap((javaPackage) => {
      const manifest = join(newuiFolder(erp, javaPackage), MANIFEST);
      if (!existsSync(manifest)) {
        return [];
      }
      const files: string[] = JSON.parse(readFileSync(manifest, "utf8")).files;
      return [
        {
          javaPackage,
          files: files.map((path) => ({ path, code: readFileSync(join(dirname(manifest), path), "utf8") })),
        },
      ];
    });
}

function check(erp: string, config: MigrationConfig): void {
  const migrations = loadMigrations(erp, config);
  const shared = migrations.filter((migration) => config.sharedProcesses.includes(migration.process.id));
  const owned = migrations.filter((migration) => !config.sharedProcesses.includes(migration.process.id));
  // Every process is compared with the one function of each name, so a divergent copy is also reported here.
  const issues = checkEquivalence(owned, installedSources(erp), shared);
  reportProblems([...ownedMigrations(config, migrations), ...shared]);
  for (const issue of issues) {
    console.error(`[not equivalent] ${issue}`);
  }
  console.log(`${owned.length} processes checked, ${shared.length} sharing names, ${issues.length} issues`);
  process.exitCode = issues.length > 0 ? 1 : 0;
}

function lint(erp: string): void {
  if (process.argv.includes("--print-eslint")) {
    console.log(JSON.stringify({ "no-restricted-syntax": ["error", ...eslintRestrictedSyntax()] }, null, 2));
    return;
  }
  const only = argument("module");
  const issues = installedSources(erp)
    .filter((source) => !only || source.javaPackage === only)
    .flatMap((source) =>
      source.files.flatMap((file) => lintModuleSource(file.code, `${source.javaPackage}/${file.path}`))
    );
  for (const issue of issues) {
    console.error(`[${issue.rule}] ${issue.file}:${issue.line} ${issue.message}`);
  }
  console.log(`${issues.length} SmartClient-only uses in the newui files`);
  process.exitCode = issues.length > 0 ? 1 : 0;
}

/** Modules of the Classic framework itself (SmartClient based): their code is the platform, not a use of it. */
const FRAMEWORK_PACKAGE = /^org\.openbravo\.(client|userinterface|service)\./;
/** Third-party or generated JavaScript in a deployed web folder. */
const NOT_MODULE_CODE = /(^|\/)(lib|libs|vendor|isomorphic|node_modules)\/|\.min\.js$|(^|\/)dist[^/]*\.js$/;
/** Core's folder in a deployed web folder: only its first level is core's own code, deeper are libraries. */
const DEPLOYED_CORE_FOLDER = "js";

/** Whether a Classic file is module code that uses the script API (not the framework nor a library). */
function isModuleCode(file: ClassicFile): boolean {
  if (FRAMEWORK_PACKAGE.test(file.module) || NOT_MODULE_CODE.test(file.path)) {
    return false;
  }
  return file.module !== DEPLOYED_CORE_FOLDER || !file.path.includes("/");
}

/** The Classic JavaScript of the modules of a deployed web folder (`<context>/web`), one folder per module. */
function deployedClassicFiles(web: string): ClassicFile[] {
  return readdirSync(web)
    .filter((javaPackage) => statSync(join(web, javaPackage)).isDirectory())
    .flatMap((javaPackage) =>
      listFiles(join(web, javaPackage), (path) => path.endsWith(JS), 6).map((path) => ({
        module: javaPackage,
        path: relative(join(web, javaPackage), path),
        content: readFileSync(path, "utf8"),
      }))
    );
}

function inventory(erp: string): void {
  const web = argument("web");
  const files = (web ? deployedClassicFiles(resolve(web)) : classicFiles(erp)).filter(isModuleCode);
  const missing = inventoryMissingApis(files);
  console.log(process.argv.includes("--json") ? JSON.stringify(missing, null, 2) : renderInventory(missing));
  console.error(`${files.length} Classic files scanned, ${missing.length} APIs not offered by the New UI`);
}

const COMMANDS: Record<string, (erp: string) => void> = {
  generate: (erp) => generate(erp, loadConfig()),
  check: (erp) => check(erp, loadConfig()),
  lint,
  inventory,
};

function main(): void {
  const command = COMMANDS[process.argv[2]];
  if (!command) {
    throw new Error(`usage: migrate.cjs ${Object.keys(COMMANDS).join("|")} --erp <erp root> [options]`);
  }
  command(resolve(required("erp")));
}

main();
