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
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { useEffect, useMemo, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { ProcessParameter } from "@workspaceui/api-client/src/api/types";
import { logger } from "@/utils/logger";
import {
  type OBOnChangeRegistry,
  type OnChangeFunction,
  runOnChangeChain,
  withDictionaryDefault,
} from "@/utils/ob/onChangeRegistry";
import { compileParameterHook, type CompiledParameterHook } from "@/utils/processes/definition/compileParameterHook";
import { namedHookScope, selectParameterHookBody } from "@/utils/processes/definition/classicFunctionNames";
import {
  createFormHandle,
  createItemProxy,
  createViewProxy,
  findParameter,
  type FieldController,
  type GridResolver,
  type MessageBarHandle,
  type ViewController,
  type ViewData,
} from "@/utils/processes/definition/scriptProxies";

/**
 * Trailing debounce (ms) applied before invoking a parameter's onChange hook.
 * Coalesces free-text keystroke bursts into a single call; discrete selectors
 * (select / boolean / date) emit one change and effectively fire immediately.
 */
const ONCHANGE_DEBOUNCE_MS = 250;

export interface UseParameterChangeHooksParams {
  /** The process modal's react-hook-form instance. */
  form: UseFormReturn;
  /** Process parameters keyed by name (form keys match `parameter.name`). */
  parameters: Record<string, ProcessParameter> | undefined;
  /** Script context injected into each hook (`{ Metadata, ...processScriptContext }`). Must be stable. */
  context: Record<string, unknown>;
  /** Backing for `view.messageBar`. */
  messageBar: MessageBarHandle;
  /** Bridge that makes the form-item mutation API (`setRequired` / `show` / …) live. */
  fieldController?: FieldController;
  /** Bridge that makes the `view` action methods + footer chrome live. */
  viewController?: ViewController;
  /** Read-only environment data surfaced on the `view`. */
  viewData?: ViewData;
  /** Resolves `view.theForm.getItem('<param>').canvas.viewGrid` to a live grid handle. */
  gridResolver?: GridResolver;
  /**
   * When `false`, value changes are absorbed into the baseline but DO NOT fire the
   * hooks. This mirrors Classic, which never fires `onChange` during the initial
   * default/FIC seeding — only on a user-initiated change. Pass the same steady-state
   * signal the callout hooks use (`open && !loading && !initializationLoading`).
   * Defaults to `true` to preserve behavior for callers that don't gate.
   */
  enabled?: boolean;
}

/**
 * Compiles each parameter's `etmetaOnParameterChange` body (or, when empty, the function a module script
 * registered under its Classic `onChangeFunction` name, see `classicFunctionNames.ts`) once and fires it when
 * the parameter's committed value changes, with the classic signature
 * `(item, view, form, grid)` (grid is `null` for non-grid parameters).
 *
 * As in Classic, the dictionary function runs in the chain of `OB.OnChangeRegistry` for the process and the
 * parameter's column name, with the functions modules registered there (see `onChangeRegistry.ts`).
 *
 * Three guards keep this safe against loops and overload:
 *  - value diff: only fires when the parameter's value actually changed;
 *  - re-entrancy: a hook's own `item.setValue` does not re-trigger that same
 *    parameter's hook;
 *  - trailing debounce: rapid changes for one parameter collapse into one call.
 */
export function useParameterChangeHooks({
  form,
  parameters,
  context,
  messageBar,
  fieldController,
  viewController,
  viewData,
  gridResolver,
  enabled = true,
}: UseParameterChangeHooksParams): void {
  // Read `enabled` through a ref so toggling it (seeding → steady state) never
  // re-subscribes the stable `form.watch` below. While disabled, the watch keeps
  // updating the baseline so the first user change after enabling fires correctly.
  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const compiledHooks = useMemo(() => {
    const map = new Map<string, CompiledParameterHook>();
    const ob = namedHookScope(context);
    for (const parameter of Object.values(parameters ?? {})) {
      const compiled = compileParameterHook(selectParameterHookBody(parameter, "onParameterChange", ob), context);
      if (compiled) {
        map.set(parameter.name, compiled);
      }
    }
    return map;
  }, [parameters, context]);

  const registry = (context.OB as { OnChangeRegistry?: OBOnChangeRegistry } | undefined)?.OnChangeRegistry;
  const registryId = viewData?.processDefinition?.id;

  useEffect(() => {
    if (compiledHooks.size === 0 && !registry) {
      return;
    }

    /** The change functions of a parameter, read when it changes: a module may register them at any time. */
    const chainFor = (name: string): OnChangeFunction[] => {
      const key = findParameter(name, parameters)?.dBColumnName ?? name;
      const registered = registryId ? registry?.getEntries(registryId, key) : undefined;
      return withDictionaryDefault(registered, compiledHooks.get(name));
    };

    const formHandle = createFormHandle(form);

    const prevValues = { ...(form.getValues() as Record<string, unknown>) };
    const firing = new Set<string>();
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const runHook = (name: string) => {
      firing.add(name);
      try {
        const item = createItemProxy(
          formHandle,
          name,
          { scriptScope: viewData?.scriptScope },
          fieldController,
          gridResolver,
          findParameter(name, parameters)
        );
        const view = createViewProxy(formHandle, parameters, {
          messageBar,
          controller: fieldController,
          viewController,
          gridResolver,
          data: viewData,
        });
        runOnChangeChain(chainFor(name), [item, view, view.theForm, null]);
      } catch (error) {
        logger.error(`[useParameterChangeHooks] onParameterChange failed for "${name}"`, error);
      } finally {
        firing.delete(name);
      }
    };

    const subscription = form.watch((values, info) => {
      const name = info?.name;
      if (!name) return;

      if (chainFor(name).length === 0) return;

      const nextValue = (values as Record<string, unknown>)[name];

      // Re-entrancy guard: ignore the echo from the hook's own setValue.
      if (firing.has(name)) {
        prevValues[name] = nextValue;
        return;
      }

      // Value-diff guard: skip no-op changes (also prevents loops).
      if (Object.is(prevValues[name], nextValue)) return;
      prevValues[name] = nextValue;

      // Seeding guard: while not in a steady/interactive state (initial default +
      // FIC seeding), absorb the change into the baseline above but do not fire the
      // hook — Classic never fires onChange during the initial seed.
      if (!enabledRef.current) return;

      const pending = timers.get(name);
      if (pending) clearTimeout(pending);
      timers.set(
        name,
        setTimeout(() => {
          timers.delete(name);
          runHook(name);
        }, ONCHANGE_DEBOUNCE_MS)
      );
    });

    return () => {
      subscription.unsubscribe();
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, [
    compiledHooks,
    registry,
    registryId,
    form,
    parameters,
    messageBar,
    fieldController,
    viewController,
    viewData,
    gridResolver,
  ]);
}
