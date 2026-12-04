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
 * Builds the module files (`web/<javaPackage>/newui/*.js`) from the New UI code stored in the `EM_ETMETA_*` columns.
 * The code is copied verbatim: it is never reformatted nor re-indented, so every function keeps exactly the text of
 * its column (multi-line template literals included). Used only by the migration tooling.
 */

import { classifyPayscriptBody } from "../moduleScope";
import {
  CLASSIC_NAME_PATTERN,
  type HookKind,
  NEW_UI_REGISTRY,
  NEW_UI_SIGNATURE_MARKER,
  PARAMETER_REGISTRY,
  PROCESS_REGISTRY,
  type RegistryName,
} from "../registryNames";
import { HOOK_COLUMNS, PAYSCRIPT_COLUMN, valueKey } from "./configScript";

export interface DictionaryParameter {
  id: string;
  name: string;
  onChangeFunction?: string | null;
  onGridLoadFunction?: string | null;
}

/** A process as the Application Dictionary defines it (Classic names included). */
export interface DictionaryProcess {
  id: string;
  name: string;
  /** Java package of the module that owns the process. */
  module: string;
  loadFunction?: string | null;
  clientSideValidation?: string | null;
  refreshFunction?: string | null;
  parameters?: DictionaryParameter[] | null;
}

/** A hook of a process or parameter, identified by the record that holds it. */
export interface HookRef {
  recordId: string;
  kind: HookKind;
}

/** The module scope (PayScript module) of a process, as the target of a patch. */
export const MODULE_SCOPE_KIND = "moduleScope";

/** What a patch applies to: a hook, or the module scope of a process (its `recordId` is the process). */
export interface PatchRef {
  recordId: string;
  kind: HookKind | typeof MODULE_SCOPE_KIND;
}

/** A change to the migrated code: `replace`, which must appear in the code, becomes `with`. */
export interface CodePatch extends PatchRef {
  replace: string;
  with: string;
  reason: string;
}

/** Decisions taken for hooks that cannot simply move under their Classic name. */
export interface MigrationRules {
  /** Hooks without a Classic name, registered by identifier (`OB.NewUI.<registry>["<id>"].<hook>`). */
  registryHooks: readonly HookRef[];
  /** Hooks that are dropped instead of migrated. */
  removedHooks: readonly HookRef[];
  /**
   * Hooks whose code comes from elsewhere instead of the column: code never published, or code updated for the New UI
   * (it replaces the column's), with the reason. A module scope can come from here too (`kind: "moduleScope"`): code a
   * process needs at load time, such as a function bound by its dictionary name.
   */
  addedHooks: ReadonlyArray<PatchRef & { code: string; reason?: string }>;
  /**
   * Changes to the migrated code of a hook or a module scope, the only exceptions to moving the code verbatim: to keep
   * Classic parity once it is shared by name, or to bring it up to date with Classic. Several patches of the same
   * target apply in order; one that no longer matches the code stops the generation.
   */
  patchedHooks?: readonly CodePatch[];
}

/** Where a migrated hook is registered. */
export type HookTarget = { classicName: string } | { registry: RegistryName; id: string };

export interface MigratedHook extends HookRef {
  target: HookTarget;
  code: string;
  /**
   * Parameter change hooks of one process that bind the same name with different code (Classic told them apart
   * inside the one function). The name then dispatches by parameter identifier to each code, kept verbatim.
   */
  variants?: Array<{ recordId: string; code: string }>;
}

/** The New UI code of one process, ready to be written to a module file. */
export interface ProcessMigration {
  process: DictionaryProcess;
  hooks: MigratedHook[];
  /** Module scope (helpers) of the process, when it is a JavaScript module and not a PayScript DSL. */
  moduleScope?: string;
  /** Code that could not be placed, to be resolved by hand. */
  problems: string[];
}

interface HookSlot extends HookRef {
  classicName?: string | null;
  registry: RegistryName;
}

const COLUMN_OF_HOOK = Object.fromEntries(
  Object.entries(HOOK_COLUMNS).map(([column, kind]) => [kind, column])
) as Record<HookKind, string>;

function sameHook(a: PatchRef, b: PatchRef): boolean {
  return a.recordId === b.recordId && a.kind === b.kind;
}

/** The code with the patches of a target applied in order, or an error when one no longer matches the code. */
function applyPatches(code: string, target: PatchRef, rules: MigrationRules): string {
  let patched = code;
  for (const patch of rules.patchedHooks?.filter((candidate) => sameHook(candidate, target)) ?? []) {
    if (!patched.includes(patch.replace)) {
      throw new Error(`patch of ${target.kind} ${target.recordId} does not match its code: ${patch.replace}`);
    }
    patched = patched.replace(patch.replace, patch.with);
  }
  return patched;
}

/** Every hook a process can have, with the Classic name stored for it. */
function hookSlots(process: DictionaryProcess): HookSlot[] {
  const processSlot = (kind: HookKind, classicName?: string | null): HookSlot => ({
    recordId: process.id,
    kind,
    classicName,
    registry: PROCESS_REGISTRY,
  });
  const slots = [
    processSlot("onLoad", process.loadFunction),
    processSlot("onProcess", process.clientSideValidation),
    processSlot("onRefresh", process.refreshFunction),
  ];
  for (const parameter of process.parameters ?? []) {
    const parameterSlot = (kind: HookKind, classicName?: string | null): HookSlot => ({
      recordId: parameter.id,
      kind,
      classicName,
      registry: PARAMETER_REGISTRY,
    });
    slots.push(parameterSlot("onParameterChange", parameter.onChangeFunction));
    slots.push(parameterSlot("onGridLoad", parameter.onGridLoadFunction));
  }
  return slots;
}

/** The code of a hook: the one given by a rule, otherwise the column value. */
function sourceCode(slot: HookSlot, values: ReadonlyMap<string, string>, rules: MigrationRules): string {
  const added = rules.addedHooks.find((hook) => sameHook(hook, slot));
  if (added) {
    return added.code.trim();
  }
  return (values.get(valueKey(COLUMN_OF_HOOK[slot.kind], slot.recordId)) ?? "").trim();
}

/** The code of a hook with its patches applied. */
function hookCode(slot: HookSlot, values: ReadonlyMap<string, string>, rules: MigrationRules): string {
  const code = sourceCode(slot, values, rules);
  return code ? applyPatches(code, slot, rules) : code;
}

function hookTarget(slot: HookSlot, rules: MigrationRules): HookTarget | undefined {
  const classicName = slot.classicName?.trim();
  if (classicName && CLASSIC_NAME_PATTERN.test(classicName)) {
    return { classicName };
  }
  if (rules.registryHooks.some((hook) => sameHook(hook, slot))) {
    return { registry: slot.registry, id: slot.recordId };
  }
  return undefined;
}

/**
 * Collects the New UI code of a process: each hook with code goes under its Classic name, or under the registry
 * when a rule says so; a hook with code and neither is reported as a problem.
 *
 * @param process the process, as the dictionary defines it
 * @param values the column values, keyed by {@link valueKey}
 * @param rules the decisions for hooks that cannot move under a Classic name
 */
export function collectProcessMigration(
  process: DictionaryProcess,
  values: ReadonlyMap<string, string>,
  rules: MigrationRules
): ProcessMigration {
  const migration: ProcessMigration = { process, hooks: [], problems: [] };
  for (const slot of hookSlots(process)) {
    if (rules.removedHooks.some((hook) => sameHook(hook, slot))) {
      continue;
    }
    const code = hookCode(slot, values, rules);
    if (!code) {
      continue;
    }
    const target = hookTarget(slot, rules);
    if (target) {
      migration.hooks.push({ recordId: slot.recordId, kind: slot.kind, target, code });
    } else {
      migration.problems.push(`${slot.kind} of ${slot.recordId} has code but no Classic name nor registry rule`);
    }
  }
  const scopeRef: PatchRef = { recordId: process.id, kind: MODULE_SCOPE_KIND };
  const addedScope = rules.addedHooks.find((hook) => sameHook(hook, scopeRef));
  const scope = (addedScope?.code ?? values.get(valueKey(PAYSCRIPT_COLUMN, process.id)) ?? "").trim();
  if (scope && classifyPayscriptBody(scope) === "module") {
    migration.moduleScope = applyPatches(scope, scopeRef, rules);
  } else if (scope) {
    migration.problems.push(`${PAYSCRIPT_COLUMN} of ${process.id} is a PayScript DSL, not a module scope`);
  }
  return migration;
}

/** Code compared line by line, ignoring indentation, trailing spaces and blank lines. */
export function normalizeCode(code: string): string {
  return code
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

interface NamedHook {
  hook: MigratedHook;
  processId: string;
}

/** Every hook of the migrations grouped by the name it is registered under, in order. */
function hooksByName(migrations: ProcessMigration[]): Map<string, NamedHook[]> {
  const byName = new Map<string, NamedHook[]>();
  for (const migration of migrations) {
    for (const hook of migration.hooks) {
      const path = targetPath(hook);
      byName.set(path, [...(byName.get(path) ?? []), { hook, processId: migration.process.id }]);
    }
  }
  return byName;
}

/** Parameter change hooks of a single process: Classic told them apart inside the one function. */
function canDispatch(group: NamedHook[]): boolean {
  return group.every(({ hook, processId }) => hook.kind === "onParameterChange" && processId === group[0].processId);
}

/**
 * The one definition of a name, or a problem: the first hook when every hook has the same code; a dispatcher by
 * parameter when they are parameter change hooks of one process; otherwise the first, reporting the difference.
 */
function definitionOf(path: string, group: NamedHook[]): { hook: MigratedHook; problem?: string } {
  const first = group[0].hook;
  const code = normalizeCode(first.code);
  if (group.every(({ hook }) => normalizeCode(hook.code) === code)) {
    return { hook: first };
  }
  if (canDispatch(group)) {
    return { hook: { ...first, variants: group.map(({ hook }) => ({ recordId: hook.recordId, code: hook.code })) } };
  }
  return { hook: first, problem: `${path} has different code in several hooks; only the first one is kept` };
}

/**
 * Keeps one definition per name: several parameters, or processes, often bind the same Classic name (as Classic,
 * where the name is one function). The definition goes with the first hook that binds the name.
 */
export function dedupeSharedNames(migrations: ProcessMigration[]): ProcessMigration[] {
  const definitions = new Map<MigratedHook, { hook: MigratedHook; problem?: string }>();
  for (const [path, group] of hooksByName(migrations)) {
    definitions.set(group[0].hook, definitionOf(path, group));
  }
  return migrations.map((migration) => {
    const kept = migration.hooks.flatMap((hook) => {
      const definition = definitions.get(hook);
      return definition ? [definition] : [];
    });
    return {
      ...migration,
      hooks: kept.map((definition) => definition.hook),
      problems: [
        ...migration.problems,
        ...kept.flatMap((definition) => (definition.problem ? [definition.problem] : [])),
      ],
    };
  });
}

/** The property access of one segment of a path: `.name`, or `["id"]` when it is not an identifier. */
function accessor(segment: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(segment) ? `.${segment}` : `[${JSON.stringify(segment)}]`;
}

/** The segments under `OB` where a hook is registered. */
export function targetSegments(hook: MigratedHook): string[] {
  if ("classicName" in hook.target) {
    return hook.target.classicName.split(".").slice(1);
  }
  return [NEW_UI_REGISTRY, hook.target.registry, hook.target.id, hook.kind];
}

/** The path the hook binding resolves (`OB.X.Y.fn`, or `OB.NewUI.processes.<id>.onLoad`). */
export function targetPath(hook: MigratedHook): string {
  return ["OB", ...targetSegments(hook)].join(".");
}

function expression(segments: string[]): string {
  return `OB${segments.map(accessor).join("")}`;
}

/** `OB.X = OB.X || {};` for every namespace the hooks are registered under, parents first. */
function namespaceLines(migrations: ProcessMigration[]): string[] {
  const namespaces: string[][] = [];
  const seen = new Set<string>();
  for (const hook of migrations.flatMap((migration) => migration.hooks)) {
    const segments = targetSegments(hook);
    for (let length = 1; length < segments.length; length++) {
      const namespace = segments.slice(0, length);
      const key = namespace.join("\u0000");
      if (!seen.has(key)) {
        seen.add(key);
        namespaces.push(namespace);
      }
    }
  }
  return namespaces.map((namespace) => `${expression(namespace)} = ${expression(namespace)} || {};`);
}

function withoutSemicolon(code: string): string {
  return code.endsWith(";") ? code.slice(0, -1).trimEnd() : code;
}

/** A function that runs, for the parameter that changed, the code of that parameter. */
function dispatcher(variants: NonNullable<MigratedHook["variants"]>): string {
  const entries = variants.map((variant) => `${JSON.stringify(variant.recordId)}: ${withoutSemicolon(variant.code)},`);
  return [
    "(item, view, form, grid) => {",
    "// One Classic function serves several parameters: each parameter keeps its own New UI code.",
    "const byParameter = {",
    ...entries,
    "};",
    "return byParameter[item.paramId]?.(item, view, form, grid);",
    "}",
  ].join("\n");
}

/** The marker of the code written with the New UI signature, under `OB.NewUI` (see `registryNames.ts`). */
const NEW_UI_SIGNATURE_CALL = `OB.${NEW_UI_REGISTRY}.${NEW_UI_SIGNATURE_MARKER}`;

/**
 * The assignment of a hook. Under a Classic name the code is wrapped with the New UI signature marker: the hook path
 * calls a function bound by its Classic name with the Classic arguments, and the migrated code has the New UI ones.
 * The marker returns the same function, so the code keeps its text.
 */
function assignment(hook: MigratedHook): string {
  const code = hook.variants ? dispatcher(hook.variants) : withoutSemicolon(hook.code);
  const value = "classicName" in hook.target ? `${NEW_UI_SIGNATURE_CALL}(${code})` : code;
  return `${expression(targetSegments(hook))} = ${value};`;
}

/** A top-level `return` of a module scope: at the start of a line, as the scopes are written. */
const TOP_LEVEL_RETURN = /^return\b/;

/**
 * A module scope without its final `return { … }`, which only exported the helpers to the hooks stored in the
 * columns. Everything else is kept verbatim.
 */
export function moduleScopeBody(scope: string): string {
  const lines = scope.split("\n");
  let start = lines.length;
  for (let index = lines.length - 1; index >= 0; index--) {
    if (TOP_LEVEL_RETURN.test(lines[index])) {
      start = index;
      break;
    }
  }
  return lines.slice(0, start).join("\n").trimEnd();
}

/**
 * The block of one process. With a module scope, the scope and the hooks go in their own function, so the helpers
 * are visible to the hooks and never collide with those of another process of the same file. The scope runs first:
 * it may replace the namespace object the hooks are registered on (Add Payment ends with `OB.APRM.AddPayment = AP`).
 */
function processBlock(migration: ProcessMigration): string[] {
  const lines = [`// ${migration.process.name} (${migration.process.id})`];
  const assignments = migration.hooks.map(assignment);
  if (!migration.moduleScope) {
    return [...lines, ...assignments];
  }
  return [...lines, "(() => {", moduleScopeBody(migration.moduleScope), ...assignments, "})();"];
}

/**
 * The content of a module file.
 *
 * @param migrations the processes whose code goes in this file
 * @param classicCounterpart the Classic file the functions come from, relative to the `newui` folder
 */
export function renderModuleFile(migrations: ProcessMigration[], classicCounterpart?: string): string {
  const names = migrations.map((migration) => migration.process.name).join(", ");
  const header = [
    "/*",
    ` * New UI implementation of the client logic of: ${names}.`,
    " *",
    " * Loaded by the New UI (not by Classic) from this module's newui/manifest.json. The file runs once per",
    " * process dialog with the process script context in scope (OB, callAction, BigDecimal, ...). Functions",
    " * are registered under the names the Application Dictionary already references for Classic, or by",
    " * process/parameter identifier under OB.NewUI when the hook has no Classic name. A function under a Classic",
    " * name is wrapped with OB.NewUI.newUiSignature: it was written with the New UI arguments, not the Classic ones.",
    ...(classicCounterpart ? [" *", ` * Classic counterpart: ${classicCounterpart}`] : []),
    " */",
  ];
  const body = migrations
    .filter((migration) => migration.hooks.length > 0 || migration.moduleScope)
    .map((migration) => processBlock(migration).join("\n"))
    .join("\n\n");
  return `${[...header, ...namespaceLines(migrations)].join("\n")}\n\n${body}\n`;
}

/** The content of `manifest.json` for the given files, in load order. */
export function renderManifest(files: string[]): string {
  return `${JSON.stringify({ apiVersion: 1, files }, null, 2)}\n`;
}
