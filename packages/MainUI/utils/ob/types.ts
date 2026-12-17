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

import type { ModuleComponentRegistry } from "@/utils/processes/definition/moduleComponentStore";
import type { OB_CONSTANTS } from "./constants";
import type { OBOnChangeRegistry } from "./onChangeRegistry";

/**
 * Shared type definitions for the `OB.*` shim exposed to migrated
 * "Defined Process" scripts in the new UI. See `obShim.ts` for the composition.
 */

/** Positional substitution params accepted by `OB.I18N.getLabel`. */
export type LabelParams = Array<string | number>;

/** A function registered through `OB.Utilities.Action.set`. */
export type ActionFn = (params?: unknown) => unknown;

/** Dependencies injected into the shim at modal-open time. */
export interface OBShimDeps {
  /**
   * Raw label resolver (e.g. `useLanguage().getLabel`). Returns the template
   * string for a key, or the key itself when not found. Positional `%n`
   * substitution is applied by the shim, not by this function.
   */
  getLabel?: (key: string) => string;
  /** Current UI language code (e.g. `"en_US"`, `"es_ES"`). */
  language?: string | null;
  /**
   * Routes a built-in action type (everything not registered via
   * `Action.set`) to the host's side-effect handlers. Injected so `utils/ob`
   * stays free of any React-layer dependency. Returns `true` when handled.
   */
  dispatchBuiltinAction?: (name: string, payload: unknown) => boolean;
  /**
   * Performs the kernel action call backing `OB.RemoteCallManager.call`
   * (e.g. the modal's `callAction`). Injected so `utils/ob` stays free of any
   * React / fetch layer. `queryParams` are the encoded classic `requestParams`.
   * Resolves with the parsed response body as `data`.
   */
  remoteCall?: (
    handler: string,
    params: Record<string, unknown>,
    queryParams?: Record<string, string>
  ) => Promise<{ data: unknown }>;
  /**
   * Shows a warning dialog and resolves when the user closes it (e.g. the modal's `warn`). `RemoteCallManager.call`
   * shows the kernel error message with it, as Classic does.
   */
  warn?: (message: string) => Promise<unknown>;
  /**
   * Performs the datasource fetch backing `OB.Datasource.create(...).fetchData`
   * (e.g. the modal's `callDatasource`). Injected so `utils/ob` stays free of
   * any React / fetch layer. Resolves with the parsed response body as `data`.
   */
  fetchDatasource?: (entity: string, payload: Record<string, unknown>) => Promise<{ data: unknown }>;
  /** Session user identity (id/name/username), for `OB.User`. */
  user?: { id?: string; name?: string; username?: string };
  /**
   * AD window id the shim is scoped to. Used as the default `windowId` for
   * `PropertyStore.get`, so a script that reads a preference without passing one
   * still resolves the window-scoped entry, as classic does through the view.
   */
  windowId?: string;
  /** Etendo Classic base URL, for `OB.Application.contextUrl` and `OB.Utilities.getLocationUrlWithoutFragment`. */
  classicHost?: string | null;
}

/** Where classic `OB.I18N.getLabelFromServer` delivers a label: `object[property] = label`, or a call when a function. */
export type LabelTarget = Record<string, unknown>;

export interface OBI18N {
  getLabel: (key: string, params?: LabelParams) => string;
  /**
   * Classic `OB.I18N.getLabelFromServer(key, params, object, property)`: reads a message that is not in the
   * label catalog and delivers it to `object[property]` (called when it is a function). Also resolves with the
   * label, `undefined` when the message does not exist.
   */
  getLabelFromServer: (
    key: string,
    params?: LabelParams,
    object?: LabelTarget,
    property?: string
  ) => Promise<string | undefined>;
}

export interface OBFormat {
  defaultDecimalSymbol: string;
  defaultGroupingSymbol: string;
  defaultGroupingSize: number;
  defaultNumericMask: string;
}

export interface OBUtilitiesNumber {
  JSToOBMasked: (
    value: unknown,
    mask?: string,
    decSeparator?: string,
    groupSeparator?: string,
    groupInterval?: number
  ) => unknown;
}

export interface OBAction {
  set: (name: string, action: ActionFn) => boolean;
  execute: (name: string, params?: unknown, delay?: number) => unknown;
  /**
   * Dispatches an action JSON array (or a single action object). Each entry
   * `{ name: payload }` runs its registered function (via `set`) or, failing
   * that, the built-in handler for that type. Returns `true` once processed.
   */
  executeJSON: (jsonArray: unknown, threadId?: unknown, delay?: number, processView?: unknown) => boolean;
}

export interface OBUtilities {
  Number: OBUtilitiesNumber;
  Action: OBAction;
  generateRandomString: (
    stringLength: number,
    allowLowerCaseChars?: boolean,
    allowUpperCaseChars?: boolean,
    allowDigits?: boolean,
    allowSpecialChars?: boolean
  ) => string;
  encodeXMLEscape: (text: unknown) => string;
  /** URL of the Classic context, ending in `/` (see `classicContextUrl`). */
  getLocationUrlWithoutFragment: () => string;
}

export interface OBPropertyStore {
  /**
   * Reads a preference, matching classic `OB.PropertyStore.get(propertyName, windowId)`:
   * the window-scoped key wins over the global one. When `windowId` is omitted, the shim's
   * own window id is used, and failing that only the global key resolves.
   */
  get: (key: string, windowId?: string) => string | undefined;
  /**
   * Writes a preference, matching classic `OB.PropertyStore.set(propertyName, value, windowId, noSetInServer)`:
   * stored at once for the session (under `key_windowId` when a window is given) and, unless `noSetInServer`,
   * saved for the user in the server. Saving at System level (`setAsSystem`) is not supported.
   */
  set: (key: string, value: unknown, windowId?: string, noSetInServer?: boolean) => void;
}

/**
 * Classic `OB.Constants` namespace. Exposes the SmartClient identifiers migrated scripts use to build
 * compound display-field keys, e.g. `'currency' + OB.Constants.FIELDSEPARATOR + OB.Constants.IDENTIFIER`
 * → `'currency$_identifier'`.
 */
export type OBConstants = typeof OB_CONSTANTS;

/** Classic `OB.Application`: the data of the Etendo Classic application the scripts read. */
export interface OBApplication {
  /** URL of the Classic context, ending in `/`. */
  contextUrl: string;
}

/** Classic `OB.User` identity, mapped 1:1 from the session user (`OB.User.id` is `AD_User_ID`). */
export interface OBUser {
  id: string;
  name: string;
  userName: string;
}

export interface OBTestRegistry {
  /** No-op: test infrastructure is not migrated. */
  register: (name: string, obj?: unknown) => void;
  /** The registered test objects: always empty, so Classic code that skips confirmations in tests does not. */
  registry: Record<string, unknown>;
}

/** Minimal classic RPC response sentinel; scripts check `status < 0` for errors. */
export type RemoteCallResponse = { status: number };
/** Minimal classic RPC request sentinel exposing the caller context. */
export type RemoteCallRequest = { clientContext?: unknown };
/** Classic `OB.RemoteCallManager.call` callback shape. */
export type RemoteCallback = (response: RemoteCallResponse, data: unknown, request: RemoteCallRequest) => void;

export interface OBRemoteCallManager {
  /**
   * Calls a server action handler and invokes `callback(response, data, request)`
   * with the classic contract. `data` is the POST body and `requestParams` is
   * sent as URL query parameters (non-string values JSON-encoded, as classic);
   * `errorCallback` (when a function) receives transport failures instead of
   * `callback`.
   */
  call: (
    actionName: string,
    data?: Record<string, unknown>,
    requestParams?: unknown,
    callback?: RemoteCallback,
    callerContext?: unknown,
    errorCallback?: RemoteCallback
  ) => void;
}

/** Minimal classic datasource response sentinel; scripts check `status < 0` for errors. */
export type DatasourceResponse = { status: number; totalRows: number };
/** Minimal classic datasource request sentinel exposing the criteria back to the callback. */
export type DatasourceRequest = { criteria?: unknown };
/** Classic `dataSource.fetchData` callback shape. */
export type DatasourceCallback = (response: DatasourceResponse, data: unknown[], request: DatasourceRequest) => void;

/** Subset of the classic `OB.Datasource.create` config consumed by the façade. */
export interface DatasourceConfig {
  /** Classic datasource URL; its last path segment is the entity name. */
  dataURL?: string;
  /** Explicit entity name (fallback when no `dataURL` is given). */
  entity?: string;
  /** Alternate explicit entity name (fallback). */
  dataSource?: string;
  /** Extra request params merged into every `fetchData` payload. */
  requestProperties?: { params?: Record<string, unknown> };
  [key: string]: unknown;
}

export interface OBDatasourceInstance {
  /**
   * Imperative fetch. `criteria` is sent in the request payload (the classic
   * `fetchData(callback)` overload is also honoured); `callback(response, data,
   * request)` receives `{ status, totalRows }`, the row array, and `{ criteria }`.
   */
  fetchData: (criteria?: unknown, callback?: DatasourceCallback) => void;
  /** Preloads client-only records; once set, `fetchData` resolves from them. */
  setCacheData: (records: unknown[]) => void;
}

export interface OBDatasource {
  /** Creates a REST datasource façade backed by the injected `fetchDatasource`. */
  create: (config?: DatasourceConfig) => OBDatasourceInstance;
}

/**
 * The `OB` object injected into compiled process scripts. The index signature
 * tolerates module-namespace writes such as `OB.APRM = OB.APRM || {}` performed
 * by migrated scripts.
 */
/**
 * `OB.NewUI`: the New UI namespace of the module files. Module files add the hooks registered by identifier under it
 * (`processes`, `parameters`).
 */
export interface OBNewUI extends Record<string, unknown> {
  /** Marks a hook bound by its Classic name as written with the New UI signature; returns the same function. */
  newUiSignature: <T>(fn: T) => T;
  /** The React components the module files register by name (`OB.NewUI.components.register(name, Component)`). */
  components: ModuleComponentRegistry;
  /**
   * Shows a registered component and resolves with the value it passes to `onClose`. Set on the `OB` of a process
   * script context; the same function is the script-scope `openComponent`.
   */
  openComponent?: (name: string, props?: Record<string, unknown>) => Promise<unknown>;
}

export interface OBShim {
  PropertyStore: OBPropertyStore;
  I18N: OBI18N;
  Format: OBFormat;
  Utilities: OBUtilities;
  /** Classic `OB.Constants.*` identifiers (e.g. `FIELDSEPARATOR`, `IDENTIFIER`). */
  Constants: OBConstants;
  Application: OBApplication;
  Styles: Record<string, unknown>;
  /** Classic `OB.MessageBar.TYPE_*` severity constants. */
  MessageBar: Record<string, string>;
  TestRegistry: OBTestRegistry;
  RemoteCallManager: OBRemoteCallManager;
  Datasource: OBDatasource;
  /** Classic `OB.User.*` session identity (Section 8.6). */
  User: OBUser;
  /** Classic `OB.OnChangeRegistry`: change functions per field, besides the dictionary one. */
  OnChangeRegistry: OBOnChangeRegistry;
  NewUI: OBNewUI;
  [namespace: string]: unknown;
}
