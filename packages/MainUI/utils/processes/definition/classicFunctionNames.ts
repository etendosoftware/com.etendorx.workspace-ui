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
 * Binding of process and parameter hooks to the functions the module extension scripts register on the `OB`
 * object of a process dialog (see `uiExtensions.ts`).
 *
 * Precedence, for every hook:
 * 1. its `EM_ETMETA_*` field, when it has code (also the rollback path: code put back in the field wins);
 * 2. the Classic function name of the same hook (`OB.X.Y.fn`, as the Application Dictionary stores it);
 * 3. only when both are empty, a function registered by identifier:
 *    `OB.NewUI.processes["<processId>"].<hook>` or `OB.NewUI.parameters["<parameterId>"].<hook>`.
 *
 * A hook bound to a registered function becomes a small delegating body that calls the shared runner injected
 * in the script context (`CLASSIC_HOOK_RUNNER`). Every existing hook path keeps receiving a string body, so the
 * standard execution, the Pick & Execute pre-submit validation and nested processes need no change.
 */

import type { ProcessDefinition, ProcessParameter } from "@workspaceui/api-client/src/api/types";
import { logger } from "@/utils/logger";
import {
  describeUiExtensionFailures,
  errorMessage,
  getUiExtensionFailures,
} from "@/utils/processes/definition/uiExtensionFailures";
import { registerSessionReset } from "@/utils/session/resetSessionState";
import { HOOK_CONVENTION, type HookConvention, invokerFor } from "@/utils/processes/definition/hookConventions";
import { bindsManualHandler, DIRECT_EXECUTE_BODY } from "@/utils/processes/definition/manualHandler";
import {
  CLASSIC_NAME_PATTERN,
  type HookKind,
  type InvokedHookKind,
  NEW_UI_REGISTRY,
  PARAMETER_REGISTRY,
  PROCESS_REGISTRY,
  type RegistryName,
} from "@/utils/processes/definition/registryNames";

export { type HookKind, NEW_UI_REGISTRY, PARAMETER_REGISTRY, PROCESS_REGISTRY };

/** Script context key of the runner that calls a hook resolved by name. */
export const CLASSIC_HOOK_RUNNER = "__runClassicHook";

/** AD_Message of a hook resolved by name that failed: `%0` is the hook name, `%1` the error. */
export const HOOK_FAILED_MESSAGE = "ETMETA_NewUIHookFailed";
/** AD_Message of a hook name with no function while a module script failed: `%0` the name, `%1` the files. */
export const HOOK_UNAVAILABLE_MESSAGE = "ETMETA_NewUIHookUnavailable";

/** An Application Dictionary identifier. Only such identifiers are turned into code. */
const RECORD_ID_PATTERN = /^[0-9A-F]{32}$/i;

/** Hooks whose caller already shows a thrown error: the runner does not show it a second time. */
const HOOKS_SURFACED_BY_CALLER: ReadonlySet<InvokedHookKind> = new Set<InvokedHookKind>(["onProcess"]);

/** Names already reported as missing in this session, so the console is not flooded on every render. */
const warnedNames = new Set<string>();
registerSessionReset(() => warnedNames.clear());

/** Where a hook comes from. */
export interface HookSource {
  kind: HookKind;
  /** The `EM_ETMETA_*` body. */
  body?: string | null;
  /** The Classic function name stored in the dictionary for the same hook. */
  classicName?: string | null;
  /** Identifier registration: the registry and the process or parameter id. */
  registry?: { name: RegistryName; id?: string | null };
}

/** The process hook bodies the dialog runs, after applying the precedence above. */
export interface EffectiveProcessHooks {
  etmetaOnload: string | null;
  etmetaOnprocess: string | null;
  etmetaOnRefresh: string | null;
}

interface MessageBarLike {
  setMessage: (severity: string, title: string | null, text: string) => void;
}

interface LabelSource {
  I18N?: { getLabel?: (key: string, params?: Array<string | number>) => string };
}

/**
 * Resolves a function path (`OB.X.Y.fn`) against an `OB` object.
 *
 * @returns the function, or undefined when the path is not under `OB` or nothing defines it.
 */
export function resolveClassicFunction(name: string | null | undefined, ob: unknown): CallableFunction | undefined {
  const parts = name?.trim().split(".") ?? [];
  if (parts.length < 2 || parts[0] !== "OB") {
    return undefined;
  }
  let current: unknown = ob;
  for (const part of parts.slice(1)) {
    if (current === null || (typeof current !== "object" && typeof current !== "function")) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "function" ? (current as CallableFunction) : undefined;
}

/** The trimmed Classic name, or undefined when it is empty or not an `OB.*` name. */
function validClassicName(name: string | null | undefined): string | undefined {
  const trimmed = name?.trim();
  if (trimmed && CLASSIC_NAME_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

/** Path of a hook registered by identifier, or undefined when the identifier is not valid. */
function registryPath(source: HookSource): string | undefined {
  const id = source.registry?.id;
  if (!source.registry || !id || !RECORD_ID_PATTERN.test(id)) {
    return undefined;
  }
  return `OB.${NEW_UI_REGISTRY}.${source.registry.name}.${id}.${source.kind}`;
}

/**
 * A body that calls the runner with the hook kind, the function path, the arguments it receives and the calling
 * convention of the binding (see `hookConventions.ts`).
 */
export function buildDelegatingBody(
  kind: HookKind,
  path: string,
  convention: HookConvention = HOOK_CONVENTION.NEW_UI
): string {
  const quoted = (value: string) => JSON.stringify(value);
  return `(...args) => ${CLASSIC_HOOK_RUNNER}(${quoted(kind)}, ${quoted(path)}, args, ${quoted(convention)})`;
}

function warnMissingOnce(name: string): void {
  if (warnedNames.has(name)) {
    return;
  }
  warnedNames.add(name);
  logger.warn(`[uiExtensions] ${name} has no New UI implementation (no EM_ETMETA_* body, no module script)`);
}

/**
 * Whether a Classic name is bound: when a function implements it, or when a failed module script may be the cause
 * (the runner then reports which file). Classic parity: a name with no function behind it is a silent no-op (e.g.
 * Process Shipment's onChangeDocumentAction), so it stays unbound and only the console says why.
 */
export function bindsClassicName(name: string, ob: unknown): boolean {
  if (resolveClassicFunction(name, ob) || getUiExtensionFailures().length > 0) {
    return true;
  }
  warnMissingOnce(name);
  return false;
}

/** Binds a Classic name, see {@link bindsClassicName}. */
function selectByClassicName(
  kind: HookKind,
  name: string,
  ob: unknown,
  convention: HookConvention = HOOK_CONVENTION.CLASSIC
): string | undefined {
  return bindsClassicName(name, ob) ? buildDelegatingBody(kind, name, convention) : undefined;
}

/** Binds an identifier registration, only when a module script defines it. */
function selectByRegistry(source: HookSource, ob: unknown): string | undefined {
  const path = registryPath(source);
  if (path && resolveClassicFunction(path, ob)) {
    return buildDelegatingBody(source.kind, path);
  }
  return undefined;
}

/**
 * Chooses the body a hook runs.
 *
 * @param source where the hook can come from
 * @param ob     the dialog's `OB` object, or undefined when the process does not bind module scripts (manual and
 *               custom-component processes keep their current path)
 * @returns the body to compile, or undefined when the hook has none
 */
export function selectHookBody(source: HookSource, ob: unknown): string | undefined {
  if (source.body?.trim()) {
    return source.body;
  }
  if (!ob) {
    return undefined;
  }
  if (source.classicName?.trim()) {
    const name = validClassicName(source.classicName);
    return name ? selectByClassicName(source.kind, name, ob) : undefined;
  }
  return selectByRegistry(source, ob);
}

/** The body of one of a parameter's hooks. */
export function selectParameterHookBody(
  parameter: ProcessParameter,
  kind: "onParameterChange" | "onGridLoad",
  ob: unknown
): string | undefined {
  const isChange = kind === "onParameterChange";
  return selectHookBody(
    {
      kind,
      body: isChange ? parameter.etmetaOnParameterChange : parameter.etmetaOnGridLoad,
      classicName: isChange ? parameter.onChangeFunction : parameter.onGridLoadFunction,
      registry: { name: PARAMETER_REGISTRY, id: parameter.id },
    },
    ob
  );
}

const NO_PROCESS_HOOKS: EffectiveProcessHooks = { etmetaOnload: null, etmetaOnprocess: null, etmetaOnRefresh: null };

/**
 * The hooks of a manual process with no New UI field code (see `manualHandler.ts`). Classic opens no dialog for it,
 * so only its handler runs: the dialog executes directly and its onProcess calls the handler the Classic way. With
 * no module function behind the handler, it has no hooks at all.
 */
function manualHandlerHooks(processDefinition: ProcessDefinition, ob: unknown): EffectiveProcessHooks {
  const handler = String(processDefinition.javaClassName).trim();
  const onProcess = ob ? selectByClassicName("onProcess", handler, ob, HOOK_CONVENTION.MANUAL) : undefined;
  if (!onProcess) {
    return NO_PROCESS_HOOKS;
  }
  return { etmetaOnload: DIRECT_EXECUTE_BODY, etmetaOnprocess: onProcess, etmetaOnRefresh: null };
}

/** The process hook bodies the dialog runs. */
export function resolveProcessHookBodies(processDefinition: ProcessDefinition, ob: unknown): EffectiveProcessHooks {
  if (bindsManualHandler(processDefinition)) {
    return manualHandlerHooks(processDefinition, ob);
  }
  const registry = { name: PROCESS_REGISTRY, id: processDefinition.id } as const;
  const select = (kind: HookKind, body: string | null | undefined, classicName: string | null | undefined) =>
    selectHookBody({ kind, body, classicName, registry }, ob) ?? null;
  return {
    etmetaOnload: select("onLoad", processDefinition.etmetaOnload, processDefinition.loadFunction),
    etmetaOnprocess: select("onProcess", processDefinition.etmetaOnprocess, processDefinition.clientSideValidation),
    etmetaOnRefresh: select("onRefresh", processDefinition.etmetaOnRefresh, processDefinition.refreshFunction),
  };
}

/** The `OB` object hooks of this script context bind to, when the context carries the runner. */
export function namedHookScope(context: Record<string, unknown>): unknown {
  return context[CLASSIC_HOOK_RUNNER] ? context.OB : undefined;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as PromiseLike<unknown> | null)?.then === "function";
}

/** A text of the catalog with its `%n` parameters, read through the dialog's `OB.I18N`. */
function label(ob: unknown, key: string, params: string[]): string {
  const getLabel = (ob as LabelSource | undefined)?.I18N?.getLabel;
  return getLabel ? getLabel(key, params) : `${key}: ${params.join(" ")}`;
}

export type ClassicHookRunner = (
  kind: InvokedHookKind,
  path: string,
  args: unknown[],
  convention?: HookConvention
) => unknown;

/**
 * Builds the runner that calls the function registered under a path. The path is resolved on every call.
 *
 * Errors are never silent: a function that throws (or rejects), or a path that has no function while a module
 * script failed to load, is logged and shown in the process message bar (except for the hooks whose caller already
 * shows it), and then thrown again, so each hook path keeps its own flow (abort the submit, stop the onLoad).
 */
export function createClassicHookRunner({ ob, messageBar }: { ob: unknown; messageBar?: MessageBarLike }) {
  const report = (kind: InvokedHookKind, text: string, error?: unknown) => {
    logger.error(`[uiExtensions] ${text}`, error ?? "");
    if (!HOOKS_SURFACED_BY_CALLER.has(kind)) {
      messageBar?.setMessage?.("error", null, text);
    }
  };
  const fail = (kind: InvokedHookKind, path: string, error: unknown): never => {
    report(kind, label(ob, HOOK_FAILED_MESSAGE, [path, errorMessage(error)]), error);
    throw error;
  };

  const runner: ClassicHookRunner = (kind, path, args, convention = HOOK_CONVENTION.NEW_UI) => {
    const fn = resolveClassicFunction(path, ob);
    if (!fn) {
      const text = label(ob, HOOK_UNAVAILABLE_MESSAGE, [path, describeUiExtensionFailures(getUiExtensionFailures())]);
      report(kind, text);
      throw new Error(text);
    }
    let result: unknown;
    try {
      result = invokerFor(kind, convention, fn)(fn, args, ob);
    } catch (error) {
      return fail(kind, path, error);
    }
    if (isThenable(result)) {
      return Promise.resolve(result).catch((error: unknown) => fail(kind, path, error));
    }
    return result;
  };
  return runner;
}
