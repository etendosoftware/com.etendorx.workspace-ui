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

import type { OBRemoteCallManager, RemoteCallback } from "./types";

/** Classic SmartClient RPC status: `>= 0` is success, `< 0` is a transport error. */
const RPC_STATUS_SUCCESS = 0;
const RPC_STATUS_FAILURE = -1;

/** Thrown when the shim is built without a transport (a wiring bug, not a runtime failure). */
const REMOTE_CALL_NO_TRANSPORT = "OB.RemoteCallManager.call requires a remoteCall dependency";

/** Prefix the ERP proxy gives the message of a kernel error script (`OB.KernelUtilities.handleSystemException`). */
const SYSTEM_EXCEPTION_PREFIX = "Backend error: ";

/** Text Classic `OB.KernelUtilities.handleSystemException` shows before the message (Classic wording, typo included). */
export const SYSTEM_EXCEPTION_WARNING_PREFIX = "Error occured: ";

/** Request parameter written by the transport itself; a caller-provided value never overrides it. */
const ACTION_PARAM = "_action";

/** Transport injected so this module stays free of any React / fetch layer. */
export interface RemoteCallDeps {
  /** Performs the kernel action call (e.g. the modal's `callAction`), with optional URL query parameters. */
  remoteCall?: (
    handler: string,
    params: Record<string, unknown>,
    queryParams?: Record<string, string>
  ) => Promise<{ data: unknown }>;
  /** Shows a warning dialog and resolves when the user closes it (the scripts' `isc.warn`). */
  warn?: (message: string) => Promise<unknown>;
}

/** Undoes the escaping of the kernel error script (Java `StringEscapeUtils.escapeEcmaScript`). */
function unescapeEcmaScript(text: string): string {
  return text.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_match, code: string) => {
    if (code.length === 5) return String.fromCharCode(Number.parseInt(code.slice(1), 16));
    const controls: Record<string, string> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
    return controls[code] ?? code;
  });
}

/**
 * The message of a failed call when the kernel answered with its error script: an action handler threw, and Classic
 * would run `OB.KernelUtilities.handleSystemException('<message>')`. The ERP proxy turns that script into an error
 * response `{ "error": "Backend error: <message>" }`, which the kernel call rejects with as the error message.
 * Returns `null` for any other failure (connection lost, HTTP errors of the proxy, …).
 *
 * @param error - The rejection of the kernel call
 */
export function systemExceptionMessage(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  let body: unknown;
  try {
    body = JSON.parse(error.message);
  } catch {
    return null;
  }
  const text = isPlainObject(body) ? body.error : undefined;
  if (typeof text !== "string" || !text.startsWith(SYSTEM_EXCEPTION_PREFIX)) return null;
  return unescapeEcmaScript(text.slice(SYSTEM_EXCEPTION_PREFIX.length));
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Encodes classic `requestParams` as URL query parameters, the way classic
 * `OB.RemoteCallManager.call` does (SmartClient `encodeParameter`): strings are
 * sent as-is and any other value is JSON-encoded, so an object such as
 * `context` arrives as JSON and a boolean as `"true"` / `"false"`. Empty
 * values and the reserved `_action` key are skipped.
 */
export function encodeRequestParams(requestParams: unknown): Record<string, string> {
  const encoded: Record<string, string> = {};
  if (!isPlainObject(requestParams)) {
    return encoded;
  }
  for (const [key, value] of Object.entries(requestParams)) {
    if (key === ACTION_PARAM || value === undefined || value === null) {
      continue;
    }
    encoded[key] = typeof value === "string" ? value : JSON.stringify(value);
  }
  return encoded;
}

/** Prefix of a circular reference, followed by the path of the value it points to (Classic `isc.JSON.encode`). */
export const BACK_REFERENCE_MARKER = "$$BACKREF$$:";

/** Path of the root value in a back reference. */
const ROOT_PATH = "$";

const isPlainData = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && Object.getPrototypeOf(value) === Object.prototype;

/** The path of a member, as Classic writes it in a back reference. */
const memberPath = (path: string, key: string | number): string => `${path}.${key}`;

/**
 * The value of each member a script can read: a member whose getter throws (a Classic API the New UI does not
 * offer yet, reached through a view the payload carries) is left out, as it cannot be sent.
 */
function readableEntries(value: Record<string, unknown>): [string, unknown][] {
  const entries: [string, unknown][] = [];
  for (const key of Object.keys(value)) {
    try {
      entries.push([key, value[key]]);
    } catch {
      // Not readable: not sent.
    }
  }
  return entries;
}

function encodeValue(value: unknown, path: string, ancestors: Map<object, string>): unknown {
  if (value === undefined) return null;
  const isArray = Array.isArray(value);
  if (!isArray && !isPlainData(value)) return value;
  const container = value as object;
  const ancestorPath = ancestors.get(container);
  if (ancestorPath !== undefined) {
    return BACK_REFERENCE_MARKER + ancestorPath;
  }
  ancestors.set(container, path);
  const encoded = isArray
    ? (value as unknown[]).map((item, index) => encodeValue(item, memberPath(path, index), ancestors))
    : Object.fromEntries(
        readableEntries(value as Record<string, unknown>).map(([key, item]) => [
          key,
          encodeValue(item, memberPath(path, key), ancestors),
        ])
      );
  ancestors.delete(container);
  return encoded;
}

/**
 * The data of a call encoded as Classic `isc.JSON.encode` does before sending it:
 *
 * - every `undefined` value of its plain objects and arrays is sent as `null` (JSON drops an `undefined` key, and a
 *   handler reading it, `getString("strDescription")`, then fails);
 * - a value that contains itself is sent once, and its inner occurrences as a back reference
 *   (`"$$BACKREF$$:<path>"`). A response action receives the dialog's view (`paramObj._processView`) and a script
 *   may send that payload as is, as Classic scripts do.
 *
 * @param value - The data of the call
 */
export function withNullsForUndefined(value: unknown): unknown {
  return encodeValue(value, ROOT_PATH, new Map());
}

/**
 * Builds the `OB.RemoteCallManager` namespace. `call` is a callback-style
 * adapter over the injected `remoteCall` (the kernel action call), so migrated
 * classic scripts keep their `(response, data, request)` callback contract:
 *
 * - On success it invokes `callback({ status: 0 }, data, { clientContext })`,
 *   where `data` is the parsed JSON body. Business errors arrive as a normal
 *   response (HTTP 200 with `data.message.severity === 'error'`) and the script
 *   inspects `data`, exactly like classic.
 * - When the action handler threw, the kernel answers with its error script and
 *   Classic runs it: a warning "Error occured: <message>", and then `callback`
 *   with `status: 0` and no data. The New UI shows the same warning through
 *   `deps.warn` and calls `callback({ status: 0 }, null, …)` once the user
 *   closed it: the warning lives in the process dialog, which a script that
 *   finishes in its callback closes.
 * - On any other failure (rejected call) it invokes `errorCallback` when one
 *   was provided, otherwise `callback`, with `{ status: -1 }` so classic
 *   `response.status < 0` error branches keep working.
 *
 * `data` is the POST body and `requestParams` travels as URL query parameters
 * (see `encodeRequestParams`), so action handlers reading
 * `parameters.get(...)` receive them as in classic.
 */
export function createRemoteCallManager(deps: RemoteCallDeps): OBRemoteCallManager {
  const call = (
    actionName: string,
    data?: Record<string, unknown>,
    requestParams?: unknown,
    callback?: RemoteCallback,
    callerContext?: unknown,
    errorCallback?: RemoteCallback
  ): void => {
    const remoteCall = deps.remoteCall;
    if (!remoteCall) {
      throw new Error(REMOTE_CALL_NO_TRANSPORT);
    }
    const request = { clientContext: callerContext };
    const body = withNullsForUndefined(data ?? {}) as Record<string, unknown>;
    remoteCall(actionName, body, encodeRequestParams(requestParams))
      .then((result) => {
        callback?.({ status: RPC_STATUS_SUCCESS }, result.data, request);
      })
      .catch(async (error: unknown) => {
        const systemMessage = systemExceptionMessage(error);
        if (systemMessage !== null) {
          await deps.warn?.(SYSTEM_EXCEPTION_WARNING_PREFIX + systemMessage);
          callback?.({ status: RPC_STATUS_SUCCESS }, null, request);
          return;
        }
        const onError = typeof errorCallback === "function" ? errorCallback : callback;
        onError?.({ status: RPC_STATUS_FAILURE }, null, request);
      });
  };

  return { call };
}
