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
 * Finds the Classic JavaScript file that defines a function name, so the New UI file of a process is placed next to
 * it (same module, same grouping as the Classic files). Used only by the migration tooling.
 */

import type { DictionaryProcess, ProcessMigration } from "./moduleFiles";

/** A Classic JavaScript file of a module. */
export interface ClassicFile {
  module: string;
  /** Path relative to the module web folder. */
  path: string;
  content: string;
}

/** Where the New UI code of a process goes. */
export interface FileLocation {
  module: string;
  /** The Classic file the code comes from, relative to the module web folder. */
  classicPath?: string;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whether a file assigns the name (`OB.X.fn = …`) or defines it in an object literal (`OB.X = { fn: … }`). */
function defines(content: string, name: string): boolean {
  if (new RegExp(`(^|[^\\w.$])${escapeRegExp(name)}\\s*=[^=]`, "m").test(content)) {
    return true;
  }
  const parent = name.slice(0, name.lastIndexOf("."));
  const last = name.slice(name.lastIndexOf(".") + 1);
  const literal = new RegExp(
    `(^|[^\\w.$])${escapeRegExp(parent)}\\s*=\\s*\\{[\\s\\S]*?[\\s,{]${escapeRegExp(last)}\\s*:`
  );
  return literal.test(content);
}

/** The Classic file that defines a function name, or undefined when no file defines it (a dangling name). */
export function findClassicDefinition(name: string, files: readonly ClassicFile[]): ClassicFile | undefined {
  return files.find((file) => defines(file.content, name));
}

/** The Classic names stored for a process and its parameters. */
export function classicNamesOf(process: DictionaryProcess): string[] {
  const names = [process.loadFunction, process.clientSideValidation, process.refreshFunction];
  for (const parameter of process.parameters ?? []) {
    names.push(parameter.onChangeFunction, parameter.onGridLoadFunction);
  }
  return names.map((name) => name?.trim() ?? "").filter((name) => name.length > 0);
}

/**
 * Where the code of a process goes: next to the Classic file that defines one of its names (the names of the hooks
 * that have code first), or in the module of the process when no Classic file defines them.
 */
export function locateProcess(migration: ProcessMigration, files: readonly ClassicFile[]): FileLocation {
  const owner = migration.process.module;
  // The files of the module that owns the process are searched first: another module may also assign the name.
  const ordered = [...files.filter((file) => file.module === owner), ...files.filter((file) => file.module !== owner)];
  const migratedNames = migration.hooks.flatMap((hook) =>
    "classicName" in hook.target ? [hook.target.classicName] : []
  );
  for (const name of [...migratedNames, ...classicNamesOf(migration.process)]) {
    const definition = findClassicDefinition(name, ordered);
    if (definition) {
      return { module: definition.module, classicPath: definition.path };
    }
  }
  return { module: migration.process.module };
}
