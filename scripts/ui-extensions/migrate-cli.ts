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
 * Tooling to adapt the Classic process JavaScript of the modules to New UI module files (`web/<javaPackage>/newui/`).
 *
 *   node scripts/ui-extensions/migrate.cjs lint --erp <erp root> [--module <javaPackage>] [--print-eslint]
 *   node scripts/ui-extensions/migrate.cjs inventory --erp <erp root> [--web <deployed web folder>] [--json]
 *
 *   node scripts/ui-extensions/migrate.cjs pending --erp <erp root> [--module <javaPackage>] [--json]
 *
 * `pending` lists the processes whose classic UI functions no `newui` file defines yet, the simplest first.
 * `lint` reports the SmartClient-only code of the `newui` files (or, with --print-eslint, prints the same rules as
 * ESLint selectors). `inventory` lists the Classic script API the modules' JavaScript uses that the New UI does not
 * offer yet, the most used first (with --web, the modules of a deployed context, JAR modules included). See
 * docs/process/definition/module-scripts-migration.md.
 *
 * Module developers get it as `newui-check.cjs`, a single file built by build-migration-kit.mjs: keep it free of
 * dependencies.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
  inventoryMissingApis,
  renderInventory,
} from "../../packages/MainUI/utils/processes/definition/migration/apiInventory";
import {
  eslintRestrictedSyntax,
  lintModuleSource,
} from "../../packages/MainUI/utils/processes/definition/migration/apiUsage";
import {
  DICTIONARY_TABLES,
  type ModuleDictionary,
  findPendingMigrations,
  parseDictionaryTable,
  pendingOfModule,
  renderPending,
} from "../../packages/MainUI/utils/processes/definition/migration/pendingMigrations";
import type { ClassicFile, ModuleSource } from "../../packages/MainUI/utils/processes/definition/migration/sources";

const CORE_PACKAGE = "org.openbravo";
/**
 * Module that holds the New UI files of core: the build minifies core's own web folder with a compressor that only
 * understands ES5, so its files would break the build and lose their source.
 */
const CORE_NEWUI_PACKAGE = "org.openbravo.client.application";
const NEWUI = "newui";
const MANIFEST = "manifest.json";
const JS = ".js";
const SOURCE_DICTIONARY = "src-db/database/sourcedata";
/** Where the JAR dependencies are unpacked, core included when the installation has it as a JAR. */
const JAR_FOLDER = "build/etendo";
const MODULE_FOLDERS = ["modules_core", "modules", `${JAR_FOLDER}/modules_core`, `${JAR_FOLDER}/modules`];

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
    return existsSync(join(erp, SOURCE_DICTIONARY)) ? erp : join(erp, JAR_FOLDER);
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
  return javaPackage === CORE_PACKAGE
    ? join(moduleFolder(erp, javaPackage), "web")
    : join(moduleFolder(erp, javaPackage), "web", javaPackage);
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

function lint(erp: string): void {
  if (process.argv.includes("--print-eslint")) {
    console.log(JSON.stringify({ "no-restricted-syntax": ["error", ...eslintRestrictedSyntax()] }, null, 2));
    return;
  }
  const only = argument("module");
  const sources = installedSources(erp).filter((source) => !only || source.javaPackage === only);
  if (sources.length === 0) {
    throw new Error(`no ${NEWUI}/${MANIFEST} found for ${only ? `module ${only}` : "any module"} in ${erp}`);
  }
  const issues = sources.flatMap((source) =>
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
  console.error(`${files.length} classic UI files scanned, ${missing.length} APIs not offered by the New UI`);
}

/** The exported dictionary of every module: the tables that name JavaScript functions. */
function installedDictionary(erp: string): ModuleDictionary[] {
  return installedPackages(erp).map((javaPackage) => {
    const folder = join(moduleFolder(erp, javaPackage), SOURCE_DICTIONARY);
    const tables = DICTIONARY_TABLES.filter((table) => existsSync(join(folder, `${table}.xml`))).map((table) => [
      table,
      parseDictionaryTable(readFileSync(join(folder, `${table}.xml`), "utf8"), table),
    ]);
    return { module: javaPackage, tables: Object.fromEntries(tables) };
  });
}

function pending(erp: string): void {
  const dictionary = installedDictionary(erp);
  if (dictionary.every(({ tables }) => Object.keys(tables).length === 0)) {
    throw new Error(`no module with an exported dictionary (${SOURCE_DICTIONARY}) found in ${erp}`);
  }
  const only = argument("module");
  if (only) {
    moduleFolder(erp, only);
  }
  const newui = installedSources(erp).flatMap((source) => source.files.map((file) => file.code));
  const complete = findPendingMigrations(dictionary, classicFiles(erp), newui);
  const report = only ? pendingOfModule(complete, only) : complete;
  console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : renderPending(report));
}

const COMMANDS: Record<string, (erp: string) => void> = {
  pending,
  lint,
  inventory,
};

function main(): void {
  const command = COMMANDS[process.argv[2]];
  if (!command) {
    throw new Error(
      `usage: ${basename(process.argv[1])} ${Object.keys(COMMANDS).join("|")} --erp <erp root> [options]`
    );
  }
  command(resolve(required("erp")));
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
