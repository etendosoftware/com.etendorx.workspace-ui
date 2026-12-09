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

import { Metadata } from "./metadata";

export const UI_EXTENSIONS_PATH = "meta/ui-extensions";

/** One script file a module delivers for the New UI (`web/<javaPackage>/newui/<path>`). */
export interface UiExtensionFile {
  path: string;
  code: string;
}

/** The New UI extension scripts of one module, as declared in its `newui/manifest.json`. */
export interface UiExtensionModule {
  javaPackage: string;
  version: string;
  /** Version of the extension API the module was written against. */
  apiVersion: number;
  files: UiExtensionFile[];
  /** Style sheets the module's components need (manifest `styles`); absent from older servers. */
  styles?: UiExtensionFile[];
}

export interface UiExtensionsResponse {
  /** Modules in load order (dependency order: core first). */
  modules: UiExtensionModule[];
}

/** Reads the extension scripts of every active module that delivers them, in load order. */
export async function fetchUiExtensions(): Promise<UiExtensionModule[]> {
  const response = await Metadata.client.request(UI_EXTENSIONS_PATH, { method: "GET", handlesOwnError: true });
  if (!response.ok) {
    throw new Error(`Failed to fetch the UI extensions: ${response.status}`);
  }
  return (response.data as UiExtensionsResponse).modules ?? [];
}
