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
 * The SmartClient utility functions Classic scripts use from `isc` (type checks, copying and merging objects), in
 * plain JavaScript. They have no interface, so the New UI offers them as they are.
 */

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === "[object Object]";

/** `isc.isA`: SmartClient type checks. */
export const isA = {
  Number: (value: unknown): boolean => typeof value === "number" && !Number.isNaN(value),
  String: (value: unknown): boolean => typeof value === "string",
  Boolean: (value: unknown): boolean => typeof value === "boolean",
  Function: (value: unknown): boolean => typeof value === "function",
  Array: (value: unknown): boolean => Array.isArray(value),
  Object: (value: unknown): boolean => value !== null && typeof value === "object",
  Date: (value: unknown): boolean => value instanceof Date,
  RegularExpression: (value: unknown): boolean => value instanceof RegExp,
  emptyString: (value: unknown): boolean => value === null || value === undefined || value === "",
  nonemptyString: (value: unknown): boolean => typeof value === "string" && value !== "",
  emptyObject: (value: unknown): boolean => isPlainObject(value) && Object.keys(value).length === 0,
};

/**
 * `isc.addProperties(target, ...sources)`: copies the properties of each source onto the target and returns it (a new
 * object when the target is missing).
 */
export function addProperties<T extends Record<string, unknown>>(
  target: T | null | undefined,
  ...sources: Array<Record<string, unknown> | null | undefined>
): T {
  const result = (target ?? {}) as T;
  for (const source of sources) {
    if (source) {
      Object.assign(result, source);
    }
  }
  return result;
}

/** `isc.clone(value)`: a deep copy of arrays, plain objects and dates; anything else is returned as it is. */
export function clone<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => clone(entry)) as T;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as T;
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)])) as T;
  }
  return value;
}

/** `isc.shallowClone(value)`: a copy of an array or a plain object, one level deep. */
export function shallowClone<T>(value: T): T {
  if (Array.isArray(value)) {
    return [...value] as T;
  }
  return isPlainObject(value) ? ({ ...value } as T) : value;
}
