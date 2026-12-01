import { NEW_RECORD_ID, TAB_MODES, URL_PREFIXS } from "@/utils/url/constants";
import type { TabState, WindowState, WindowRecoveryInfo } from "@/utils/window/constants";
import { API_IFRAME_FORWARD_PATH } from "@workspaceui/api-client/src/api/constants";

/** Tab entry that is drilled into form view, so its selected record is guaranteed to be present. */
type FormViewTabEntry = [tabId: string, tabState: TabState & { selectedRecord: string }];

/**
 * Tells whether a tab entry is currently drilled into form view on a persisted record.
 *
 * That is the only tab state the URL can represent: on reload the recovery pipeline reopens
 * `ti_N`/`ri_N` in form view, so encoding a tab that merely has a grid row selected would restore a
 * form the user never opened. A record still being created (`NEW_RECORD_ID`) is excluded too, since
 * its `selectedRecord` is the row that was selected before the form was opened.
 *
 * @param entry - `[tabId, tabState]` entry to evaluate
 * @returns True when the tab must contribute its tab and record identifiers to the URL
 */
export const isFormViewTabEntry = (entry: [string, TabState]): entry is FormViewTabEntry => {
  const [, tabState] = entry;

  if (tabState.form?.mode !== TAB_MODES.FORM) {
    return false;
  }
  if (tabState.form?.recordId === NEW_RECORD_ID) {
    return false;
  }
  return !!tabState.selectedRecord;
};

/**
 * Finds the deepest tab of a window that is in form view.
 *
 * @param window - Window whose tabs are inspected
 * @returns The entry to encode, undefined when the window shows only grids
 */
export const findDeepestFormViewTab = (window: WindowState): FormViewTabEntry | undefined => {
  const formViewTabs = Object.entries(window.tabs).filter(isFormViewTabEntry);

  if (formViewTabs.length === 0) {
    return undefined;
  }

  return formViewTabs.reduce((deepest, current) => (current[1].level > deepest[1].level ? current : deepest));
};

/**
 * Builds URL parameters for multiple windows based on their current state.
 * Generates URL parameters with indexed format for each window, including the deepest tab that is
 * in form view. Windows showing only grids contribute their window identifier alone, so leaving a
 * form view (Cancel, close, Escape) drops the tab and record identifiers from the URL and a reload
 * no longer reopens the last record.
 *
 * @param windows - Array of WindowState objects to encode into URL parameters
 * @returns URL parameter string with indexed window, tab, and record identifiers
 *
 * @example
 * // With 2 windows: first has no records, second has its level 1 tab in form view
 * const windows = [
 *   { windowIdentifier: "143", tabs: {} },
 *   { windowIdentifier: "144", tabs: {
 *     "tab1": { level: 0, selectedRecord: "rec1", form: {} },
 *     "tab2": { level: 1, selectedRecord: "rec2", form: { mode: "form", recordId: "rec2" } }
 *   }}
 * ];
 * const params = buildWindowsUrlParams(windows);
 * // Returns: "wi_0=143&wi_1=144&ti_1=tab2&ri_1=rec2"
 */
export const buildWindowsUrlParams = (windows: WindowState[]): string => {
  const params = new URLSearchParams();

  windows.forEach((window, index) => {
    // Always add window identifier
    params.set(`${URL_PREFIXS.WINDOW_IDENTIFIER}_${index}`, window.windowIdentifier);

    const deepestFormViewTab = findDeepestFormViewTab(window);

    if (deepestFormViewTab) {
      const [tabId, tabState] = deepestFormViewTab;

      // Add tab and record to URL
      params.set(`${URL_PREFIXS.TAB_IDENTIFIER}_${index}`, tabId);
      params.set(`${URL_PREFIXS.RECORD_IDENTIFIER}_${index}`, tabState.selectedRecord);
    }
  });

  return params.toString();
};

/**
 * Extracts recovery information for all windows from URL parameters
 */
export const parseWindowRecoveryData = (searchParams: URLSearchParams): WindowRecoveryInfo[] => {
  const recoveryData: WindowRecoveryInfo[] = [];

  // Extract window identifiers
  searchParams.forEach((value, key) => {
    if (key.startsWith(URL_PREFIXS.WINDOW_IDENTIFIER)) {
      const index = key.split("_")[1];
      const tabId = searchParams.get(`${URL_PREFIXS.TAB_IDENTIFIER}_${index}`);
      const recordId = searchParams.get(`${URL_PREFIXS.RECORD_IDENTIFIER}_${index}`);

      recoveryData.push({
        windowIdentifier: value,
        tabId: tabId || undefined,
        recordId: recordId || undefined,
        hasRecoveryData: !!(tabId && recordId),
      });
    }
  });

  return recoveryData;
};

/**
 * Validates URL parameter consistency for recovery
 */
export const validateRecoveryParameters = (recoveryInfo: WindowRecoveryInfo): boolean => {
  // Both tabId and recordId must be present together, or neither
  return (!recoveryInfo.tabId && !recoveryInfo.recordId) || (!!recoveryInfo.tabId && !!recoveryInfo.recordId);
};

/**
 * Cleans invalid recovery parameters from URL
 */
export const cleanInvalidRecoveryParams = (searchParams: URLSearchParams): URLSearchParams => {
  const cleanParams = new URLSearchParams(searchParams);
  const recoveryData = parseWindowRecoveryData(searchParams);

  recoveryData.forEach((info, index) => {
    if (!validateRecoveryParameters(info)) {
      // Remove inconsistent parameters
      cleanParams.delete(`${URL_PREFIXS.TAB_IDENTIFIER}_${index}`);
      cleanParams.delete(`${URL_PREFIXS.RECORD_IDENTIFIER}_${index}`);
    }
  });

  return cleanParams;
};

/**
 * Removes all recovery parameters from URL
 */
export const removeRecoveryParameters = (searchParams: URLSearchParams): URLSearchParams => {
  const cleanParams = new URLSearchParams();

  searchParams.forEach((value, key) => {
    const isRecoveryParam =
      key.startsWith(URL_PREFIXS.WINDOW_IDENTIFIER) ||
      key.startsWith(URL_PREFIXS.TAB_IDENTIFIER) ||
      key.startsWith(URL_PREFIXS.RECORD_IDENTIFIER);

    if (!isRecoveryParam) {
      cleanParams.set(key, value);
    }
  });

  return cleanParams;
};

/**
 * Removes parameters for specific window index
 */
export const removeWindowParameters = (searchParams: URLSearchParams, windowIndex: number): URLSearchParams => {
  const cleanParams = new URLSearchParams(searchParams);

  cleanParams.delete(`${URL_PREFIXS.WINDOW_IDENTIFIER}_${windowIndex}`);
  cleanParams.delete(`${URL_PREFIXS.TAB_IDENTIFIER}_${windowIndex}`);
  cleanParams.delete(`${URL_PREFIXS.RECORD_IDENTIFIER}_${windowIndex}`);

  return cleanParams;
};

/**
 * URL params with `newWindow` in place of the open instance `replacedIdentifier`, at its same index (so it keeps
 * its position when the windows are rebuilt from the URL); appended when that instance is not in the URL.
 *
 * @param currentParams - Current URL params
 * @param replacedIdentifier - Identifier of the instance to replace, or `undefined` to append
 * @param newWindow - Window instance, tab and record to open
 */
export const setWindowInUrl = (
  currentParams: URLSearchParams,
  replacedIdentifier: string | undefined,
  newWindow: { windowIdentifier: string; tabId: string; recordId: string }
): string => {
  const slot = replacedIdentifier ? findWindowIndex(currentParams, replacedIdentifier) : undefined;
  if (slot === undefined) {
    return appendWindowToUrl(currentParams, newWindow);
  }
  const params = new URLSearchParams(currentParams);
  params.set(`${URL_PREFIXS.WINDOW_IDENTIFIER}_${slot}`, newWindow.windowIdentifier);
  params.set(`${URL_PREFIXS.TAB_IDENTIFIER}_${slot}`, newWindow.tabId);
  params.set(`${URL_PREFIXS.RECORD_IDENTIFIER}_${slot}`, newWindow.recordId);
  return params.toString();
};

/** URL index (`wi_<index>`) of the window instance `windowIdentifier`, or `undefined` when it is not there. */
const findWindowIndex = (params: URLSearchParams, windowIdentifier: string): string | undefined => {
  const prefix = `${URL_PREFIXS.WINDOW_IDENTIFIER}_`;
  for (const [key, value] of params.entries()) {
    if (key.startsWith(prefix) && value === windowIdentifier) {
      return key.slice(prefix.length);
    }
  }
  return undefined;
};

/**
 * Appends a new window to existing URL parameters.
 *
 * Reads current URL parameters and adds a new window at the next available index.
 * The WindowProvider's useEffect will later reconstruct the complete URL from state,
 * ensuring all windows are properly synchronized.
 *
 * @param currentParams - Current URLSearchParams from the browser
 * @param newWindow - Object containing the new window's information
 * @returns Complete URL parameter string with new window appended
 *
 * @example
 * const currentParams = new URLSearchParams("wi_0=143_1000&ti_0=BPartnerTab&ri_0=1000001");
 * const newWindow = {
 *   windowIdentifier: "144_2000",
 *   tabId: "LocationTab",
 *   recordId: "2000015"
 * };
 * const params = appendWindowToUrl(currentParams, newWindow);
 * // Returns: "wi_0=143_1000&ti_0=BPartnerTab&ri_0=1000001&wi_1=144_2000&ti_1=LocationTab&ri_1=2000015"
 */
export const appendWindowToUrl = (
  currentParams: URLSearchParams,
  newWindow: {
    windowIdentifier: string;
    tabId: string;
    recordId: string;
  }
): string => {
  // Clone current parameters to avoid mutation
  const params = new URLSearchParams(currentParams);

  // Find the next available index by counting existing window identifiers
  let nextIndex = 0;
  while (params.has(`${URL_PREFIXS.WINDOW_IDENTIFIER}_${nextIndex}`)) {
    nextIndex++;
  }

  // Add new window at the next index
  params.set(`${URL_PREFIXS.WINDOW_IDENTIFIER}_${nextIndex}`, newWindow.windowIdentifier);
  params.set(`${URL_PREFIXS.TAB_IDENTIFIER}_${nextIndex}`, newWindow.tabId);
  params.set(`${URL_PREFIXS.RECORD_IDENTIFIER}_${nextIndex}`, newWindow.recordId);

  return params.toString();
};

/**
 * Bookmark tab configuration for Etendo Classic navigation.
 */
interface EtendoBookmarkTab {
  viewId: string;
  params: Record<string, string | boolean>;
}

/**
 * Serializes a value in Etendo Classic bookmark format.
 * - Keys without quotes
 * - Strings wrapped in __ (double underscore)
 * - Booleans and numbers as-is
 */
const serializeEtendoValue = (value: unknown): string => {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "boolean" || typeof value === "number") {
    return String(value);
  }
  if (typeof value === "string") {
    return `__${value}__`;
  }
  if (Array.isArray(value)) {
    return `[${value.map(serializeEtendoValue).join(",")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value)
      .map(([k, v]) => `${k}:${serializeEtendoValue(v)}`)
      .join(",");
    return `{${entries}}`;
  }
  return String(value);
};

/**
 * Encodes a string for Etendo Classic URL format.
 * Uses encodeURIComponent but keeps `:`, `,`, `/`, `&`, and `=` unencoded so
 * the resulting URL fragment matches the canonical SmartClient bookmark
 * (RFC 3986 §3.5 allows these as `sub-delims` / `pchar` in fragments without
 * encoding). Critical for `obManualURL` values that carry a query string:
 * the SmartClient hash parser (`isc.JSON.decode` after `__→"`) does NOT run
 * `decodeURIComponent`, so any `%26`/`%3D` left in the fragment would land
 * literally inside `obManualURL` and propagate to the iframe path that
 * `OBClassicWindow` builds — breaking the legacy report popup with a 404.
 */
const encodeEtendoBookmark = (serialized: string): string => {
  return encodeURIComponent(serialized)
    .replace(/%3A/g, ":")
    .replace(/%2C/g, ",")
    .replace(/%2F/g, "/")
    .replace(/%26/g, "&")
    .replace(/%3D/g, "=");
};

/**
 * Extracts the context path from a base URL.
 * For example: "http://localhost:8080/etendo" -> "/etendo"
 *
 * @param baseUrl - The base URL to extract context from
 * @returns The context path with leading slash
 */
export const extractContextPath = (baseUrl: string): string => {
  // Remove trailing slash if present
  const cleanUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  // Find the last slash and extract everything after it
  const lastSlashIndex = cleanUrl.lastIndexOf("/");
  if (lastSlashIndex === -1) {
    return "";
  }
  return cleanUrl.substring(lastSlashIndex);
};

/**
 * Builds the legacy location URL for the redirect endpoint.
 * This is the destination URL that will be encoded in the location parameter.
 *
 * @param contextPath - The context path (e.g., "/etendo")
 * @param encoded - The encoded bookmark data
 * @param kioskMode - Whether to include kiosk mode flag
 * @returns The location URL ready to be encoded
 */
const buildLocationUrl = (contextPath: string, encoded: string, kioskMode: boolean): string => {
  const kioskParam = kioskMode ? "?kiosk=true" : "";
  return `${contextPath}/${kioskParam}#${encoded}`;
};

/**
 * Separator the SmartClient classic UI uses inside {@code obManualURL} between
 * the process path and its query string. The classic OBClassicWindow JS
 * (`obManualURL.replace('?', '&')`) normalises the URL to this shape before
 * concatenating to {@code Menu.html?url=...}, so when the report URL carries
 * parameters we feed them to the bookmark already in the canonical form.
 */
const OB_MANUAL_URL_PARAMS_SEPARATOR = "&";

/**
 * Combines the process path with an optional query string into the
 * {@code obManualURL} value the SmartClient bookmark expects. Returns the
 * path unchanged when no params are provided (Sidebar entries) and uses the
 * classic UI's canonical {@code &} separator when params are present (post-
 * process reports such as Sales Invoice → Posted).
 */
const buildObManualURL = (processUrl: string, params?: string): string => {
  if (!params) {
    return processUrl;
  }
  return `${processUrl}${OB_MANUAL_URL_PARAMS_SEPARATOR}${params}`;
};

/**
 * Builds the params of the {@code OBClassicWindow} bookmark tab, as the Classic menu does
 * ({@code ob-application-menu.js}). {@code formId} is only added when given, because the bookmark
 * serializes a missing value as {@code null}.
 */
const buildClassicTabParams = (obManualURL: string, tabTitle: string, formId?: string): Record<string, string> => {
  const tabParams: Record<string, string> = { obManualURL, command: "DEFAULT", tabTitle };
  if (formId) {
    tabParams.formId = formId;
  }
  return tabParams;
};

/**
 * Builds a complete Etendo Classic URL using bookmark navigation.
 *
 * The generated URL:
 * - When token is provided: Uses redirect endpoint with location and token params
 *   Format: {baseUrl}{API_IFRAME_FORWARD_PATH}/redirect?location={encodedLocation}&token={token}
 * - When token is null: Returns legacy URL format
 *   Format: {baseUrl}[?kiosk=true]/#encoded_bookmark
 *
 * Kiosk mode:
 * - kiosk=true hides both Top Navigation and Tab Bar
 * - Must be defined BEFORE the hash (#)
 *
 * @param baseUrl - Base Etendo Classic URL (e.g. http://localhost:8080/etendo)
 * @param processUrl - Manual process URL (e.g. /ad_actionButton/ExpenseSOrder.html)
 * @param tabTitle - Title shown on the process tab
 * @param kioskMode - Enables kiosk UI restrictions when true
 * @param token - JWT token for authentication. If null, returns legacy URL format
 * @param params - Optional query string appended to {@code obManualURL} using
 *   the classic UI's canonical {@code &} separator (no leading {@code ?} or
 *   {@code &}). Required for post-process reports that need to reach Menu.html
 *   already filtered (e.g. {@code Command=DIRECT&inpRecord=...}); omit for
 *   plain Sidebar entries.
 */
export const buildEtendoViewUrl = ({
  baseUrl,
  viewId,
  token,
}: {
  baseUrl: string;
  viewId: string;
  token: string | null;
}): string => {
  const viewTab: EtendoBookmarkTab = { viewId, params: {} };
  const bookmarkData = { st: 1, bm: [viewTab] };
  const encoded = encodeEtendoBookmark(serializeEtendoValue(bookmarkData));

  if (!token) {
    return `${baseUrl}/#${encoded}`;
  }

  const contextPath = extractContextPath(baseUrl);
  const locationUrl = buildLocationUrl(contextPath, encoded, true);
  const encodedLocation = encodeURIComponent(locationUrl);
  return `${baseUrl}${API_IFRAME_FORWARD_PATH}/redirect?location=${encodedLocation}&token=${token}`;
};

export const buildEtendoClassicBookmarkUrl = ({
  baseUrl,
  processUrl,
  tabTitle,
  kioskMode,
  token,
  params,
  formId,
}: {
  baseUrl: string;
  processUrl: string;
  tabTitle: string;
  kioskMode: boolean;
  token: string | null;
  params?: string;
  /** Application Form id of the entry: Classic passes it to the tab of every Form menu entry. */
  formId?: string;
}): string => {
  const processTab: EtendoBookmarkTab = {
    viewId: "OBClassicWindow",
    params: buildClassicTabParams(buildObManualURL(processUrl, params), tabTitle, formId),
  };

  const bookmarkData = {
    st: 1,
    bm: [processTab],
  };

  const serialized = serializeEtendoValue(bookmarkData);
  const encoded = encodeEtendoBookmark(serialized);

  // If no token, return legacy URL format
  if (!token) {
    const baseWithFlags = kioskMode ? `${baseUrl}?kiosk=true` : baseUrl;
    return `${baseWithFlags}/#${encoded}`;
  }

  // Extract context path from baseUrl (e.g., "/etendo" from "http://localhost:8080/etendo")
  const contextPath = extractContextPath(baseUrl);

  // Build the location URL (destination after redirect)
  const locationUrl = buildLocationUrl(contextPath, encoded, kioskMode);

  // Encode the location URL for use as query parameter
  const encodedLocation = encodeURIComponent(locationUrl);

  // Build the final redirect URL
  return `${baseUrl}${API_IFRAME_FORWARD_PATH}/redirect?location=${encodedLocation}&token=${token}`;
};
