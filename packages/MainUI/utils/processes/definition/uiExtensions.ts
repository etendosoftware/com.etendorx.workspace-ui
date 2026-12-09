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
 * Module extension scripts: the JavaScript a module delivers for the New UI in its own repository
 * (`web/<javaPackage>/newui/`, declared in `manifest.json`), instead of pasting it into the `EM_ETMETA_*`
 * columns.
 *
 * Each file runs once per process dialog with the process script context in scope (`OB`, `callAction`,
 * `BigDecimal`, …) and registers functions under the names the Application Dictionary already references
 * for Classic, e.g. `OB.ETRVS.OnChange.organizationOnChange`. A hook whose `EM_ETMETA_*` body is empty
 * falls back to that Classic name.
 */

import { useEffect, useState } from "react";
import { fetchUiExtensions, type UiExtensionModule } from "@workspaceui/api-client/src/api/uiExtensions";
import { logger } from "@/utils/logger";
import {
  clearUiExtensionFailures,
  errorMessage,
  recordUiExtensionFailure,
} from "@/utils/processes/definition/uiExtensionFailures";
import { registerSessionReset } from "@/utils/session/resetSessionState";

/** Highest extension API version this build understands. Modules written for a newer one are skipped. */
export const SUPPORTED_UI_EXTENSIONS_API_VERSION = 1;

const NO_MODULES: UiExtensionModule[] = [];

let pending: Promise<UiExtensionModule[]> | null = null;

/** Forgets the scripts and failures of the session, so the next consumer requests them again. */
/** Attribute that marks the `<style>` elements of the module style sheets (its value names the sheet). */
export const MODULE_STYLE_ATTRIBUTE = "data-newui-module-style";

function styleElements(): HTMLStyleElement[] {
  if (typeof document === "undefined") return [];
  return [...document.head.querySelectorAll<HTMLStyleElement>(`style[${MODULE_STYLE_ATTRIBUTE}]`)];
}

/**
 * Adds the style sheets the modules declare (manifest `styles`) to the page, once each: a sheet already present is
 * replaced with the deployed code. Classic loads the style sheets of its modules the same way, once for the session.
 *
 * @param modules the modules of the extension API, in load order
 */
export function applyUiExtensionStyles(modules: UiExtensionModule[]): void {
  if (typeof document === "undefined") return;
  const present = new Map(styleElements().map((element) => [element.getAttribute(MODULE_STYLE_ATTRIBUTE), element]));
  for (const module of modules) {
    for (const style of module.styles ?? []) {
      const name = sourceName(module, style.path);
      const element = present.get(name) ?? document.createElement("style");
      element.setAttribute(MODULE_STYLE_ATTRIBUTE, name);
      element.textContent = style.code;
      if (!element.isConnected) document.head.appendChild(element);
    }
  }
}

/** Removes the module style sheets from the page (the session ended). */
export function removeUiExtensionStyles(): void {
  for (const element of styleElements()) {
    element.remove();
  }
}

export function resetUiExtensions(): void {
  pending = null;
  clearUiExtensionFailures();
  removeUiExtensionStyles();
}

registerSessionReset(resetUiExtensions);

/** Name of a file in the browser developer tools and in error messages. */
function sourceName(module: UiExtensionModule, path: string): string {
  return `newui/${module.javaPackage}/${path}`;
}

/**
 * Compiles every file once, without running it, as soon as the scripts arrive. A file with a syntax error is
 * recorded, reported and left out, so it fails at login with a clear message instead of later inside a process;
 * the other files keep working.
 */
function keepValidSyntax(modules: UiExtensionModule[]): UiExtensionModule[] {
  return modules.map((module) => ({
    ...module,
    files: module.files.filter((file) => {
      try {
        new Function(`${file.code}\n//# sourceURL=${sourceName(module, file.path)}`); // NOSONAR typescript:S1523
        return true;
      } catch (error) {
        recordUiExtensionFailure({
          javaPackage: module.javaPackage,
          path: file.path,
          stage: "syntax",
          message: errorMessage(error),
        });
        logger.error(`[uiExtensions] ${sourceName(module, file.path)} has a syntax error and was not loaded`, error);
        return false;
      }
    }),
  }));
}

function keepSupported(modules: UiExtensionModule[]): UiExtensionModule[] {
  return modules.filter((module) => {
    if (module.apiVersion > SUPPORTED_UI_EXTENSIONS_API_VERSION) {
      logger.warn(
        `[uiExtensions] Skipping ${module.javaPackage}: written for extension API ${module.apiVersion}, ` +
          `this UI supports up to ${SUPPORTED_UI_EXTENSIONS_API_VERSION}`
      );
      return false;
    }
    return true;
  });
}

/** Fetches the extension scripts once per session; later calls share the same request. */
export function loadUiExtensions(): Promise<UiExtensionModule[]> {
  if (!pending) {
    pending = fetchUiExtensions()
      .then(keepSupported)
      .then(keepValidSyntax)
      .then((modules) => {
        applyUiExtensionStyles(modules);
        return modules;
      })
      .catch((error) => {
        logger.error("[uiExtensions] Failed to load the module extension scripts", error);
        pending = null;
        return NO_MODULES;
      });
  }
  return pending;
}

/** The extension scripts of every module, and whether they arrived (or failed to arrive). */
export interface UiExtensionsState {
  modules: UiExtensionModule[];
  ready: boolean;
}

const NOT_READY: UiExtensionsState = { modules: NO_MODULES, ready: false };

/**
 * The extension scripts of every module, loaded on first use. `ready` turns true once the shared request settles,
 * so a process dialog can wait for them before running its onLoad. Never ready while disabled.
 */
export function useUiExtensions(enabled: boolean): UiExtensionsState {
  const [state, setState] = useState<UiExtensionsState>(NOT_READY);
  useEffect(() => {
    if (!enabled) {
      setState(NOT_READY);
      return;
    }
    let cancelled = false;
    loadUiExtensions().then((modules) => {
      if (!cancelled) {
        setState({ modules, ready: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return state;
}

/**
 * Runs every extension file, in module load order, with the given script context in scope. The files register
 * their functions on the context's `OB` object. A failing file is recorded and logged and does not stop the others.
 */
export function applyUiExtensions(modules: UiExtensionModule[], context: Record<string, unknown>): void {
  if (modules.length === 0) {
    return;
  }
  const keys = Object.keys(context);
  const values = Object.values(context);
  for (const module of modules) {
    for (const file of module.files) {
      try {
        // The code comes from the web folder of an installed module, served read-only by the authenticated
        // metadata API: the same trust level as the JavaScript Classic loads from that folder.
        // `sourceURL` names the file in the browser developer tools, so it can be debugged like a real file.
        const run = new Function(...keys, `${file.code}\n//# sourceURL=${sourceName(module, file.path)}`); // NOSONAR typescript:S1523
        run(...values);
      } catch (error) {
        recordUiExtensionFailure({
          javaPackage: module.javaPackage,
          path: file.path,
          stage: "run",
          message: errorMessage(error),
        });
        logger.error(`[uiExtensions] Failed to run ${sourceName(module, file.path)}`, error);
      }
    }
  }
}
