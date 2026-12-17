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
 * Module extension script files that could not be used in this session: a syntax error found when the scripts
 * arrive (`syntax`) or an error thrown while a file registers its functions (`run`). Kept so the UI can tell an
 * administrator about them and explain why a process hook is missing, instead of failing silently.
 */

export type UiExtensionFailureStage = "syntax" | "run";

export interface UiExtensionFailure {
  javaPackage: string;
  path: string;
  stage: UiExtensionFailureStage;
  message: string;
}

const failures = new Map<string, UiExtensionFailure>();

/** Records a failing file once (a file that fails in every dialog is reported a single time). */
export function recordUiExtensionFailure(failure: UiExtensionFailure): void {
  const key = `${failure.javaPackage}/${failure.path}/${failure.stage}`;
  if (!failures.has(key)) {
    failures.set(key, failure);
  }
}

/** The failing files of this session, in the order they were found. */
export function getUiExtensionFailures(): UiExtensionFailure[] {
  return [...failures.values()];
}

export function clearUiExtensionFailures(): void {
  failures.clear();
}

/** Short description of the failing files, e.g. `com.acme.mod/main.js (syntax: Unexpected token)`. */
export function describeUiExtensionFailures(list: UiExtensionFailure[]): string {
  return list.map((f) => `${f.javaPackage}/${f.path} (${f.stage}: ${f.message})`).join("; ");
}

/** The message of a thrown value, whatever was thrown. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
