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
 * Automatic equivalence check of the migration: loads every module file in a test context and verifies that each
 * hook that has code in an `EM_ETMETA_*` column resolves, through the same name the New UI binds, to a function
 * whose source is that code. It also reports the names defined by more than one module. Used only by the
 * migration tooling; nothing here runs in the application.
 */

import { moduleScopeBody, normalizeCode, type ProcessMigration, targetPath } from "./moduleFiles";
import { markNewUiSignature, NEW_UI_REGISTRY, NEW_UI_SIGNATURE_MARKER } from "../registryNames";

export { normalizeCode };

export interface ModuleSource {
  javaPackage: string;
  /** The files of the module, in manifest order. */
  files: Array<{ path: string; code: string }>;
}

/** A value a module file wrote under `OB`. */
export interface Definition {
  module: string;
  file: string;
  value: unknown;
}

export interface LoadResult {
  /** Every path written under `OB`, with each write in load order. */
  definitions: Map<string, Definition[]>;
  /** The `OB` object as the files left it: a later write may replace a namespace and lose what was under it. */
  ob: Record<string, unknown>;
  /** Files that could not be compiled or run. */
  failures: string[];
}

/** `OB` namespaces the platform provides: reading them never fails while a file registers its functions. */
const PLATFORM_NAMESPACES = [
  "Constants",
  "Format",
  "I18N",
  "PropertyStore",
  "RemoteCallManager",
  "Styles",
  "Utilities",
] as const;

const SANDBOX = "__equivalenceSandbox";

/** A value that accepts any use (read, call, construct, write), for the platform objects a file may touch. */
function createStub(): unknown {
  const stub: unknown = new Proxy(() => undefined, {
    get: (_target, property) => (property === "then" ? undefined : stub),
    apply: () => stub,
    construct: () => stub as object,
    set: () => true,
  });
  return stub;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

/**
 * An `OB` object that records who writes each path. Objects written under it are recorded too, so both
 * `OB.X.fn = …` and `OB.X = { fn: … }` are seen.
 */
function createRecordingOb(record: (path: string, value: unknown) => void, stub: unknown): Record<string, unknown> {
  const wrapped = new WeakSet<object>();
  const wrap = (target: Record<string, unknown>, path: string): Record<string, unknown> => {
    const proxy = new Proxy(target, {
      set: (object, property, value) => {
        const childPath = `${path}.${String(property)}`;
        // An object already under OB (`OB.X = OB.X || {}`) is not new: its members were recorded when written.
        const isNewObject = isPlainObject(value) && !wrapped.has(value);
        object[property as string] = isNewObject ? wrap(value, childPath) : value;
        record(childPath, value);
        if (isNewObject) {
          for (const [key, nested] of Object.entries(value)) {
            record(`${childPath}.${key}`, nested);
          }
        }
        return true;
      },
    });
    wrapped.add(proxy);
    return proxy;
  };
  const platform: Record<string, unknown> = Object.fromEntries(PLATFORM_NAMESPACES.map((name) => [name, stub]));
  // The real marker, not the stub: a file that wraps its code with it must still register that code.
  platform[NEW_UI_REGISTRY] = wrap({ [NEW_UI_SIGNATURE_MARKER]: markNewUiSignature }, `OB.${NEW_UI_REGISTRY}`);
  return wrap(platform, "OB");
}

/**
 * Runs the module files, in the given order, on one recording `OB`. Free identifiers other than the JavaScript
 * globals (`BigDecimal`, `callAction`, `isc`…) resolve to a permissive stub, since registering functions must not
 * need them.
 */
export function loadModuleSources(modules: ModuleSource[]): LoadResult {
  const definitions = new Map<string, Definition[]>();
  const failures: string[] = [];
  let current = { module: "", file: "" };
  const stub = createStub();
  const ob = createRecordingOb((path, value) => {
    definitions.set(path, [...(definitions.get(path) ?? []), { ...current, value }]);
  }, stub);
  const sandbox = new Proxy(
    { OB: ob },
    {
      has: (target, property) => property in target || !(property in globalThis),
      // `with` asks for Symbol.unscopables: answering the stub would hide every name.
      get: (target, property) => {
        if (property === Symbol.unscopables) {
          return undefined;
        }
        return property in target ? target[property as "OB"] : stub;
      },
    }
  );
  for (const module of modules) {
    for (const file of module.files) {
      current = { module: module.javaPackage, file: file.path };
      try {
        // Test-only evaluation of the module files under review, in a sandbox; never part of the application.
        new Function(SANDBOX, `with (${SANDBOX}) {\n${file.code}\n}`)(sandbox); // NOSONAR typescript:S1523
      } catch (error) {
        failures.push(`${module.javaPackage}/${file.path}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  return { definitions, failures, ob };
}

/** Paths written with a function by more than one module. */
export function findDuplicateNames(definitions: Map<string, Definition[]>): string[] {
  const duplicates: string[] = [];
  for (const [path, writes] of definitions) {
    const modules = new Set(writes.filter((write) => typeof write.value === "function").map((write) => write.module));
    if (modules.size > 1) {
      duplicates.push(`${path}: ${[...modules].join(", ")}`);
    }
  }
  return duplicates;
}

/**
 * Whether a function has the code of a hook: the same code, or a dispatcher by parameter that holds the code under
 * the identifier of the hook's parameter (see `dedupeSharedNames`).
 */
function hasCode(fn: CallableFunction, hook: ProcessMigration["hooks"][number]): boolean {
  const source = normalizeCode(fn.toString());
  const code = normalizeCode(hook.code);
  return (
    source === code ||
    (source.includes(`${JSON.stringify(hook.recordId)}: ${code}`) && hook.kind === "onParameterChange")
  );
}

/**
 * @param sameCode whether the function must have the code of the column, or only exist (a process that binds a
 *                 name another process implements)
 */
/** The value under a path (`OB.X.fn`) of the `OB` the files left. */
function resolvePath(ob: Record<string, unknown>, path: string): unknown {
  let current: unknown = ob;
  for (const segment of path.split(".").slice(1)) {
    if (current === null || (typeof current !== "object" && typeof current !== "function")) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function checkHooks(migration: ProcessMigration, ob: Record<string, unknown>, sameCode: boolean): string[] {
  const issues: string[] = [];
  for (const hook of migration.hooks) {
    const path = targetPath(hook);
    const value = resolvePath(ob, path);
    if (typeof value !== "function") {
      issues.push(`${migration.process.name}: ${hook.kind} ${path} has no function once the module files are loaded`);
    } else if (sameCode && !hasCode(value, hook)) {
      issues.push(`${migration.process.name}: ${hook.kind} ${path} differs from its column code`);
    }
  }
  return issues;
}

function checkModuleScope(migration: ProcessMigration, sources: ModuleSource[]): string[] {
  if (!migration.moduleScope) {
    return [];
  }
  const scope = normalizeCode(moduleScopeBody(migration.moduleScope));
  const found = sources.some((module) => module.files.some((file) => normalizeCode(file.code).includes(scope)));
  return found ? [] : [`${migration.process.name}: its module scope is not in any module file`];
}

/**
 * Verifies the migration of every process against the module files.
 *
 * @param migrations the code each process has in its columns
 * @param sources the module files, in load (dependency) order
 * @param sharing processes that bind names implemented by another process: their names must resolve to a function,
 *                whose code may differ from theirs
 * @returns the problems found: files that fail, hooks missing or different, module scopes missing, names defined
 *          by more than one module. Empty when the migration is equivalent.
 */
export function checkEquivalence(
  migrations: ProcessMigration[],
  sources: ModuleSource[],
  sharing: ProcessMigration[] = []
): string[] {
  const { definitions, failures, ob } = loadModuleSources(sources);
  return [
    ...failures.map((failure) => `file failed: ${failure}`),
    ...migrations.flatMap((migration) => [...checkHooks(migration, ob, true), ...checkModuleScope(migration, sources)]),
    ...sharing.flatMap((migration) => checkHooks(migration, ob, false)),
    ...findDuplicateNames(definitions).map((duplicate) => `defined by more than one module: ${duplicate}`),
  ];
}
