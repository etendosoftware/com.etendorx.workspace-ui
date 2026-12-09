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
 * The components that module files register and open (`OB.NewUI.components.register` / `openComponent`).
 *
 * A module (core, bundle or customer) renders its own process UI with a React function component written in its
 * `newui/` JavaScript, as Classic modules write their own SmartClient popups. The component is registered by name
 * when the module file runs; a hook or a manual-process handler opens it with `openComponent(name, props)` and awaits
 * the value the component passes to `onClose`. One component is shown at a time; a React host (`ModuleComponentHost`,
 * mounted by the process dialog) renders the first pending request.
 */

import type { ComponentType } from "react";
import { logger } from "@/utils/logger";

/** What the script that opens a component lends it: its kernel call and its `OB`. */
export interface ModuleComponentScope {
  callAction: (actionHandler: string, payload: Record<string, unknown>, options?: Record<string, unknown>) => unknown;
  OB: unknown;
}

/**
 * The props every module component receives: the props given to `openComponent`, plus `onClose` (settles the
 * `openComponent` promise with its argument) and `kit` (the platform API, see `ModuleComponentKit`).
 */
export interface ModuleComponentProps extends Record<string, unknown> {
  onClose: (result?: unknown) => void;
  kit: unknown;
}

export type ModuleComponent = ComponentType<ModuleComponentProps>;

/** The registry of the components module files register by name (`OB.NewUI.components`). */
export interface ModuleComponentRegistry {
  /** Registers (or replaces) the component of a name. */
  register: (name: string, component: ModuleComponent) => void;
  /** The component of a name, or undefined when no module registered it. */
  get: (name: string) => ModuleComponent | undefined;
  /** The registered names, in registration order. */
  names: () => string[];
}

/** One request to show a component. */
export interface ModuleComponentRequest {
  id: number;
  name: string;
  component: ModuleComponent;
  props: Record<string, unknown>;
  scope: ModuleComponentScope;
  resolve: (result: unknown) => void;
}

type Listener = () => void;

const queue: ModuleComponentRequest[] = [];
const listeners = new Set<Listener>();
let nextId = 1;

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Creates an empty component registry. Each `OB` shim (one per process dialog) owns one, so the module files that
 * run for a dialog register into it.
 */
export function createModuleComponentRegistry(): ModuleComponentRegistry {
  const components = new Map<string, ModuleComponent>();
  return {
    register: (name, component) => {
      if (typeof name !== "string" || !name || typeof component !== "function") {
        throw new TypeError("OB.NewUI.components.register(name, component) needs a name and a function component");
      }
      components.set(name, component);
    },
    get: (name) => components.get(name),
    names: () => [...components.keys()],
  };
}

export function subscribeModuleComponents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The request the host renders: the oldest pending one. */
export function peekModuleComponent(): ModuleComponentRequest | undefined {
  return queue[0];
}

/** Closes a request, settling its `openComponent` promise with the given result. */
export function resolveModuleComponent(id: number, result: unknown): void {
  const index = queue.findIndex((request) => request.id === id);
  if (index === -1) return;
  const [request] = queue.splice(index, 1);
  request.resolve(result);
  notifyListeners();
}

/** Closes every pending request with `undefined` (the dialog that hosts them is closing). */
export function clearModuleComponents(): void {
  if (queue.length === 0) return;
  const pending = queue.splice(0, queue.length);
  for (const request of pending) {
    request.resolve(undefined);
  }
  notifyListeners();
}

/**
 * Builds the `openComponent(name, props)` of a script: it looks the name up in the registry of the script's `OB` and
 * shows the component, lending it the script's kernel call and `OB`.
 *
 * @param registry the component registry of the script's `OB`
 * @param scope    what the component may use from the script (see {@link ModuleComponentScope})
 * @returns a function that resolves with the value the component passes to `onClose`; it rejects when no module
 *          registered the name, and resolves with `undefined` when no host is mounted
 */
export function createOpenComponent(registry: ModuleComponentRegistry, scope: ModuleComponentScope) {
  return (name: string, props: Record<string, unknown> = {}): Promise<unknown> => {
    const component = registry.get(name);
    if (!component) {
      return Promise.reject(new Error(`No module registered the component "${name}"`));
    }
    return new Promise<unknown>((resolve) => {
      if (listeners.size === 0) {
        logger.warn(`[moduleComponents] no host mounted; openComponent("${name}") resolved with undefined`);
        resolve(undefined);
        return;
      }
      queue.push({ id: nextId++, name, component, props: props ?? {}, scope, resolve });
      notifyListeners();
    });
  };
}
