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
 * The JavaScript sources the adaptation tooling reads (`scripts/ui-extensions/migrate.cjs`): the Classic files of a
 * module, which `inventory` scans, and the New UI files of a module, which `lint` checks. Used only by the tooling,
 * never by the application.
 */

/** A Classic JavaScript file of a module. */
export interface ClassicFile {
  module: string;
  /** Path relative to the module web folder. */
  path: string;
  content: string;
}

/** The New UI files (`web/<javaPackage>/newui/`) a module delivers. */
export interface ModuleSource {
  javaPackage: string;
  /** The files of the module, in manifest order. */
  files: Array<{ path: string; code: string }>;
}
