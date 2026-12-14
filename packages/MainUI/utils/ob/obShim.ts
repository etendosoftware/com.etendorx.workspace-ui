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

import { MESSAGE_BAR_TYPES } from "@/utils/processes/definition/messageBarStore";
import {
  markNewUiSignature,
  NEW_UI_REGISTRY,
  NEW_UI_SIGNATURE_MARKER,
} from "@/utils/processes/definition/registryNames";
import { buildPreferenceKey, getStoredPreference, setStoredPreference } from "@/utils/propertyStore";
import { persistPreference } from "@/utils/preferences/persistPreference";
import { createModuleComponentRegistry } from "@/utils/processes/definition/moduleComponentStore";
import { createAction } from "./action";
import { createDatasourceManager } from "./datasource";
import { createFormat } from "./format";
import { createI18N } from "./i18n";
import { OB_CONSTANTS } from "./constants";
import { createOnChangeRegistry } from "./onChangeRegistry";
import { JSToOBMasked } from "./number";
import { createRemoteCallManager } from "./remoteCallManager";
import { createStyles } from "./styles";
import type { OBPropertyStore, OBShim, OBShimDeps, OBUser } from "./types";
import { classicContextUrl, encodeXMLEscape, generateRandomString } from "./utilities";

/** SmartClient compound-field separator backing `OB.Constants.FIELDSEPARATOR`. */

/**
 * Builds the `OB.PropertyStore` namespace. `get` reads a preference the way classic
 * `OB.PropertyStore.get(propertyName, windowId)` does — window-scoped key first, then the
 * global one — falling back to `shimWindowId` when the caller passes no window id, which is
 * what classic scripts relied on the view for. `set` stores a single preference for the session and,
 * unless `noSetInServer`, for the user in the server.
 *
 * @param shimWindowId - AD window id the shim is scoped to
 */
function createPropertyStore(shimWindowId?: string): OBPropertyStore {
  return {
    get: (key: string, windowId?: string): string | undefined => getStoredPreference(key, windowId ?? shimWindowId),
    set: (key: string, value: unknown, windowId?: string, noSetInServer?: boolean): void => {
      if (noSetInServer) {
        setStoredPreference(buildPreferenceKey(key, windowId), value);
        return;
      }
      persistPreference(key, String(value), windowId);
    },
  };
}

/**
 * Builds the `OB.User` namespace: the session user's identity, mapped 1:1 from
 * the classic `OB.User` fields migrated scripts actually read (`id` is
 * `AD_User_ID`). Defaults to empty strings so the shim has a well-shaped
 * `User` even when no user is injected, matching the other namespaces.
 */
function createUser(user?: OBShimDeps["user"]): OBUser {
  return { id: user?.id ?? "", name: user?.name ?? "", userName: user?.username ?? "" };
}

/**
 * Creates the `OB` shim object compatible with legacy Openbravo/Etendo
 * expressions, injected into compiled "Defined Process" scripts so migrated
 * code can use the same `OB.*` API as the classic UI.
 *
 * A single instance is created per process modal (via `buildProcessScriptContext`)
 * and shared across onLoad / onProcess / onChange / onRefresh, so the action
 * registry and any module-namespace writes (`OB.APRM = OB.APRM || {}`) persist
 * across hooks. `Utilities.Action.executeJSON` routes built-in action types to
 * the host through `deps.dispatchBuiltinAction`, `RemoteCallManager.call` runs
 * through `deps.remoteCall`, and `Datasource.create` runs through
 * `deps.fetchDatasource`.
 *
 * @example
 * // Inside a migrated onLoad / onProcess script:
 * const showUOM = OB.PropertyStore.get('UomManagement') === 'Y';
 * const msg = OB.I18N.getLabel('APRM_Confirm', [amount]);
 */
export function createOBShim(deps: OBShimDeps = {}): OBShim {
  return {
    PropertyStore: createPropertyStore(deps.windowId),
    I18N: createI18N(deps),
    Format: createFormat(deps.language),
    Utilities: {
      Number: { JSToOBMasked },
      Action: createAction({ dispatchBuiltinAction: deps.dispatchBuiltinAction }),
      generateRandomString,
      encodeXMLEscape,
      getLocationUrlWithoutFragment: () => classicContextUrl(deps.classicHost),
    },
    Application: { contextUrl: classicContextUrl(deps.classicHost) },
    Styles: createStyles(),
    Constants: OB_CONSTANTS,
    MessageBar: MESSAGE_BAR_TYPES,
    TestRegistry: {
      register: () => {
        /* no-op: test infrastructure is not migrated */
      },
      // Classic scripts skip their confirmations when it has entries (test runs only): always empty here.
      registry: {},
    },
    RemoteCallManager: createRemoteCallManager({ remoteCall: deps.remoteCall, warn: deps.warn }),
    Datasource: createDatasourceManager({ fetchDatasource: deps.fetchDatasource }),
    User: createUser(deps.user),
    OnChangeRegistry: createOnChangeRegistry(),
    [NEW_UI_REGISTRY]: {
      [NEW_UI_SIGNATURE_MARKER]: markNewUiSignature,
      components: createModuleComponentRegistry(),
    },
  };
}
