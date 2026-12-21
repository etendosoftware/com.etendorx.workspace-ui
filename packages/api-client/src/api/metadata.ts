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

import { CacheStore } from "./cache";
import { Client, type Interceptor } from "./client";
import {
  API_DEFAULT_CACHE_DURATION,
  API_KERNEL_SERVLET,
  API_ERP_PROXY,
  API_DATASOURCE_PROXY,
  HTTP_CODES,
} from "./constants";
import { WINDOW_NOT_FOUND_ERROR_MESSAGE, WindowAccessDeniedError } from "./errors";
import { LocationClient } from "./location";
import { joinUrl } from "./utils";
import type * as Etendo from "./types";

/** Cache key prefix of the labels of a language. */
const LABELS_CACHE_PREFIX = "labels-";

export type { Etendo };

/** Settings of the clients whose screens show their own message when a request fails. */
const OWN_ERROR_CLIENT_SETTINGS = { handlesOwnError: true };

/** What `meta/formats` answers: the number masks by kind and the date patterns, in Java notation, of the installation. */
export interface InstallationFormats {
  masks: Record<string, string>;
  dateFormat?: string;
  dateTimeFormat?: string;
}

export class Metadata {
  public static client = new Client();
  /**
   * Kernel calls (callouts, form and process initialization, process execution) and datasource
   * servlet calls (form save, delete, inline save) come from screens that show their own message
   * when they fail.
   */
  public static kernelClient = new Client(undefined, OWN_ERROR_CLIENT_SETTINGS);
  public static datasourceServletClient = new Client(undefined, OWN_ERROR_CLIENT_SETTINGS);
  private static cache = new CacheStore(API_DEFAULT_CACHE_DURATION, "etendo_metadata_");
  /**
   * Window and tab definitions, kept in memory only. They are 1–3 MB each, so persisting them
   * overflowed localStorage, and every read parsed the whole JSON again. Across reloads they come
   * from the browser HTTP cache instead: the backend answers GET with a body ETag and a 304 when
   * unchanged.
   */
  private static definitions = new Map<string, unknown>();
  private static currentRoleId: string | null = null;
  private static pendingMenuRequest: Promise<Etendo.Menu[]> | null = null;
  public static loginClient = new Client();
  private static language: string | null = null;
  public static locationClient = new LocationClient();
  private static pendingRequests = new Map<string, Promise<unknown>>();
  /**
   * Labels of each language, kept for the page only. They are not persisted: the browser HTTP cache revalidates
   * `meta/labels` with its ETag, so a reload costs a 304 and a message added or changed in the ERP is seen at once.
   */
  private static labels = new Map<string, Etendo.Labels>();

  public static setBaseUrl() {
    const baseUrl = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

    // Route metadata and kernel through ERP proxy
    Metadata.client.setBaseUrl(joinUrl(baseUrl, API_ERP_PROXY));
    Metadata.removePersistedDefinitions();
    // Kernel endpoints are called via forward servlet
    Metadata.kernelClient.setBaseUrl(joinUrl(baseUrl, API_ERP_PROXY + API_KERNEL_SERVLET));
    Metadata.datasourceServletClient.setBaseUrl(joinUrl(baseUrl, API_DATASOURCE_PROXY));
    Metadata.loginClient.setBaseUrl(baseUrl);
    Metadata.locationClient.setBaseUrl(joinUrl(baseUrl, API_ERP_PROXY));
  }

  public static setLanguage(value: string) {
    const cachedLang = Metadata.cache.get<string>("current_language");
    if (cachedLang !== value) {
      Metadata.cache.clear();
      Metadata.definitions.clear();
      Metadata.cache.set("current_language", value);
    }

    Metadata.language = value;

    for (const client of [Metadata.client, Metadata.kernelClient, Metadata.datasourceServletClient]) {
      client.setLanguageHeader(value);
    }

    return Metadata;
  }

  public static setToken(token: string) {
    for (const client of [
      Metadata.client,
      Metadata.kernelClient,
      Metadata.datasourceServletClient,
      Metadata.loginClient,
      Metadata.locationClient,
    ]) {
      client.setAuthHeader(token, "Bearer");
    }

    return Metadata;
  }

  public static registerInterceptor(interceptor: Interceptor) {
    const listener1 = Metadata.client.registerInterceptor(interceptor);
    const listener2 = Metadata.kernelClient.registerInterceptor(interceptor);
    const listener3 = Metadata.datasourceServletClient.registerInterceptor(interceptor);
    const listener4 = Metadata.locationClient.registerInterceptor(interceptor);

    return () => {
      listener1();
      listener2();
      listener3();
      listener4();
    };
  }

  public static getDatasource(id: string, body: BodyInit | Record<string, unknown> | null | undefined) {
    return Metadata.datasourceServletClient.post("", {
      entity: id,
      params: body,
    });
  }

  public static async getToolbar(): Promise<Etendo.ToolbarButton[]> {
    const cached = Metadata.cache.get<Etendo.ToolbarButton[]>("toolbar");
    const toolbarHasWindowsAttribute = cached?.some((button) => !!button.windows);
    if (cached && toolbarHasWindowsAttribute) {
      return cached;
    }
    return Metadata._getToolbar();
  }

  private static _getToolbar(): Promise<Etendo.ToolbarButton[]> {
    const key = "toolbar";
    const existing = Metadata.pendingRequests.get(key);
    if (existing) return existing as Promise<Etendo.ToolbarButton[]>;

    const promise = (async () => {
      const response = await Metadata.client.post("meta/toolbar");
      const data = response.data.response.data;
      Metadata.cache.set("toolbar", data);
      return data;
    })().finally(() => {
      Metadata.pendingRequests.delete(key);
    });

    Metadata.pendingRequests.set(key, promise);
    return promise;
  }

  private static getTabCacheKey(tabId: string): string {
    let roleId = Metadata.currentRoleId;
    if (!roleId && typeof window !== "undefined") {
      roleId = localStorage.getItem("currentRoleId");
    }
    return `tab-${tabId}-${roleId || "default"}`;
  }

  private static getWindowCacheKey(windowId: string): string {
    let roleId = Metadata.currentRoleId;
    if (!roleId && typeof window !== "undefined") {
      roleId = localStorage.getItem("currentRoleId");
    }
    return `window-${windowId}-${roleId || "default"}`;
  }

  private static _getWindow(windowId: Etendo.WindowId): Promise<Etendo.WindowMetadata> {
    const key = `window-${windowId}`;
    const existing = Metadata.pendingRequests.get(key);
    if (existing) return existing as Promise<Etendo.WindowMetadata>;

    const promise = (async () => {
      const { data, ok, status } = await Metadata.client.request(`meta/window/${windowId}`, {
        // The window shows its own error (not found or access denied).
        handlesOwnError: true,
      });
      if (!ok) {
        // The ERP answers 403 when the role has no access; older backends answered 401.
        if (status === HTTP_CODES.FORBIDDEN || status === HTTP_CODES.UNAUTHORIZED) {
          throw new WindowAccessDeniedError(windowId, status);
        }
        throw new Error(WINDOW_NOT_FOUND_ERROR_MESSAGE);
      }
      // The ERP answers 200 with full read-only metadata when the role has no AD_Window_Access but
      // another role does. Strict `=== false` on purpose: an older backend (or a cache entry
      // written before the flag existed) leaves it undefined, which must NOT read as denied.
      if (data?.isWindowAccessible === false) {
        throw new WindowAccessDeniedError(windowId, status);
      }
      Metadata.definitions.set(Metadata.getWindowCacheKey(windowId), data);
      for (const tab of data.tabs) {
        Metadata.definitions.set(Metadata.getTabCacheKey(tab.id), tab);
      }
      return data as Etendo.WindowMetadata;
    })().finally(() => {
      Metadata.pendingRequests.delete(key);
    });

    Metadata.pendingRequests.set(key, promise);
    return promise;
  }

  public static async getWindow(windowId: Etendo.WindowId): Promise<Etendo.WindowMetadata> {
    const cached = Metadata.definitions.get(Metadata.getWindowCacheKey(windowId)) as Etendo.WindowMetadata | undefined;

    if (cached) {
      return cached;
    }
    return Metadata._getWindow(windowId);
  }

  private static async _getTab(tabId?: Etendo.Tab["id"]): Promise<Etendo.Tab> {
    const { data } = await Metadata.client.request(`meta/tab/${tabId}`);

    Metadata.definitions.set(Metadata.getTabCacheKey(tabId!), data);

    return data;
  }

  public static async getTab(tabId: Etendo.Tab["id"]): Promise<Etendo.Tab> {
    const cached = Metadata.definitions.get(Metadata.getTabCacheKey(tabId)) as Etendo.Tab | undefined;

    if (cached) {
      return cached;
    }
    return Metadata._getTab(tabId);
  }

  private static getLabelsCacheKey(): string {
    return `${LABELS_CACHE_PREFIX}${Metadata.language}`;
  }

  private static _getLabels(): Promise<Etendo.Labels> {
    const key = Metadata.getLabelsCacheKey();
    const existing = Metadata.pendingRequests.get(key);
    if (existing) return existing as Promise<Etendo.Labels>;

    const promise = (async () => {
      const { data } = await Metadata.client.request("meta/labels");
      Metadata.labels.set(key, data);
      return data;
    })().finally(() => {
      Metadata.pendingRequests.delete(key);
    });

    Metadata.pendingRequests.set(key, promise);
    return promise;
  }

  /**
   * Formats of the installation: the number masks (`Format.xml`) by kind of number and the date patterns
   * (`dateFormat.java`, `dateTimeFormat.java`). A mask or pattern the server does not hold is left out, and an older
   * backend without the endpoint answers an error: the caller keeps its defaults.
   */
  public static async getFormats(): Promise<InstallationFormats> {
    const { data } = await Metadata.client.request("meta/formats");
    return {
      masks: (data?.masks as Record<string, string> | undefined) ?? {},
      dateFormat: data?.dateFormat as string | undefined,
      dateTimeFormat: data?.dateTimeFormat as string | undefined,
    };
  }

  public static async getLabels(): Promise<Etendo.Labels> {
    const cached = Metadata.labels.get(Metadata.getLabelsCacheKey());

    if (cached) {
      return cached;
    }
    return Metadata._getLabels();
  }

  public static getColumns(tabId: string): Etendo.Column[] {
    return (
      (Metadata.definitions.get(Metadata.getTabCacheKey(tabId)) as { fields: Etendo.Column[] } | undefined)?.fields ??
      []
    );
  }

  public static async getMenu(forceRefresh = false): Promise<Etendo.Menu[]> {
    const cached = Metadata.cache.get<Etendo.Menu[]>("OBMenu");
    const currentRoleId = localStorage.getItem("currentRoleId");

    if (!forceRefresh && cached && cached.length && currentRoleId === Metadata.currentRoleId) {
      return cached;
    }

    // Deduplicate concurrent requests — second caller reuses the in-flight promise
    if (Metadata.pendingMenuRequest) {
      return Metadata.pendingMenuRequest;
    }

    Metadata.pendingMenuRequest = (async () => {
      try {
        // GET so the browser HTTP cache revalidates it: an unchanged menu costs a 304 (body ETag).
        const { data } = await Metadata.client.request("meta/menu");
        const menu = data.menu;
        Metadata.cache.set("OBMenu", menu);
        Metadata.currentRoleId = currentRoleId;
        return menu;
      } catch (error) {
        console.error("Error fetching menu:", error);
        throw error;
      } finally {
        Metadata.pendingMenuRequest = null;
      }
    })();

    return Metadata.pendingMenuRequest;
  }

  public static async refreshMenuOnLogin(): Promise<void> {
    Metadata.clearMenuCache();
    await Metadata.getMenu(true);
  }

  public static getCachedMenu(): Etendo.Menu[] {
    return Metadata.cache.get<Etendo.Menu[]>("OBMenu") ?? [];
  }

  public static getCachedWindow(windowId: string): Etendo.WindowMetadata {
    return (
      (Metadata.definitions.get(Metadata.getWindowCacheKey(windowId)) as Etendo.WindowMetadata | undefined) ||
      ({} as Etendo.WindowMetadata)
    );
  }

  public static clearMenuCache() {
    Metadata.cache.delete("OBMenu");
    Metadata.currentRoleId = null;
  }

  public static clearWindowCache(windowId: string) {
    Metadata.definitions.delete(Metadata.getWindowCacheKey(windowId));
  }

  /** Removes window and tab definitions and labels persisted in localStorage by earlier versions. */
  private static removePersistedDefinitions() {
    Metadata.cache.deleteWhere(
      (id) => id.startsWith("window-") || id.startsWith("tab-") || id.startsWith(LABELS_CACHE_PREFIX)
    );
  }

  /** Forgets the labels, so the next request asks the ERP again (answered with a 304 while nothing changed). */
  public static clearLabelsCache() {
    Metadata.labels.clear();
  }

  public static clearToolbarCache() {
    Metadata.cache.delete("toolbar");
  }

  public static forceWindowReload(windowId: string) {
    return Metadata._getWindow(windowId);
  }

  public static getTabsColumns(tabs?: Etendo.Tab[]) {
    return (tabs || []).reduce(
      (cols, tab) => {
        cols[tab.id] = Metadata.getColumns(tab.id);

        return cols;
      },
      {} as Record<string, Etendo.Column[]>
    );
  }

  public static evaluateExpression(expr: string, values: Record<string, unknown>) {
    const conditions = expr.split("||").map((c) => c.trim());

    return conditions.some((condition) => {
      const matches = condition.match(/OB\.Utilities\.getValue\(currentValues,['"](.+)['"]\)\s*===\s*(.+)/);
      if (!matches) return false;

      const [, property, expectedValueStr] = matches;
      const actualValue = values[property];

      if (expectedValueStr.startsWith("'") || expectedValueStr.startsWith('"')) {
        return actualValue === expectedValueStr.slice(1, -1);
      }

      return actualValue === JSON.parse(expectedValueStr);
    });
  }
}
