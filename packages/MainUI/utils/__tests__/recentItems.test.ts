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

import {
  buildRecentItemsScopeKey,
  getRecentItemName,
  readCachedRecentItems,
  RECENT_ITEMS_STORAGE_KEY,
  toRecentItem,
  trimRecentItems,
  upsertRecentItem,
  writeCachedRecentItems,
} from "@/utils/recentItems";
import { logger } from "@/utils/logger";
import {
  buildRecentItem,
  installMemoryLocalStorage,
  ORG_ID,
  OTHER_SCOPE_KEY,
  readRecentItemsCache,
  ROLE_ID,
  SCOPE_KEY,
  seedRecentItemsCache,
  USER_ID,
} from "@/test-utils/recentItems";

const [itemA, itemB, itemC] = ["a", "b", "c"].map((id) => buildRecentItem(id));

describe("utils/recentItems", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    installMemoryLocalStorage();
  });

  describe("buildRecentItemsScopeKey", () => {
    it("joins user, role and organization", () => {
      expect(buildRecentItemsScopeKey(USER_ID, ROLE_ID, ORG_ID)).toBe(`${USER_ID}|${ROLE_ID}|${ORG_ID}`);
    });

    it.each([
      [undefined, ROLE_ID, ORG_ID],
      [USER_ID, undefined, ORG_ID],
      [USER_ID, ROLE_ID, undefined],
    ])("returns an empty key while part of the session is unknown (%s, %s, %s)", (userId, roleId, orgId) => {
      expect(buildRecentItemsScopeKey(userId, roleId, orgId)).toBe("");
    });
  });

  describe("trimRecentItems / upsertRecentItem", () => {
    it("keeps only the newest items", () => {
      expect(trimRecentItems([itemA, itemB, itemC], 2)).toEqual([itemA, itemB]);
    });

    it("prepends a new item and discards the oldest beyond the size", () => {
      expect(upsertRecentItem([itemA, itemB], itemC, 2)).toEqual([itemC, itemA]);
    });

    it("moves an existing item to the front replacing the stale entry", () => {
      const renamedB = { ...itemB, name: "Renamed" };
      expect(upsertRecentItem([itemA, itemB, itemC], renamedB, 3)).toEqual([renamedB, itemA, itemC]);
    });
  });

  describe("local cache", () => {
    it("writes and reads the items of a scope without touching other scopes", () => {
      seedRecentItemsCache([itemC], OTHER_SCOPE_KEY);

      writeCachedRecentItems(SCOPE_KEY, [itemA]);

      expect(readCachedRecentItems(SCOPE_KEY)).toEqual([itemA]);
      expect(readRecentItemsCache()[OTHER_SCOPE_KEY]).toEqual([itemC]);
    });

    it("returns an empty list for an empty scope or a scope without items", () => {
      seedRecentItemsCache([itemA]);
      expect(readCachedRecentItems("")).toEqual([]);
      expect(readCachedRecentItems("missing")).toEqual([]);
    });

    it("ignores writes for an empty scope", () => {
      writeCachedRecentItems("", [itemA]);
      expect(window.localStorage.getItem(RECENT_ITEMS_STORAGE_KEY)).toBeNull();
    });

    it("returns an empty list when the cache is corrupted", () => {
      const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
      window.localStorage.setItem(RECENT_ITEMS_STORAGE_KEY, "{not-json");

      expect(readCachedRecentItems(SCOPE_KEY)).toEqual([]);
      expect(warn).toHaveBeenCalled();
    });

    it("logs instead of throwing when the cache cannot be written", () => {
      const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
      (window.localStorage.setItem as jest.Mock).mockImplementation(() => {
        throw new Error("quota exceeded");
      });

      expect(() => writeCachedRecentItems(SCOPE_KEY, [itemA])).not.toThrow();
      expect(warn).toHaveBeenCalled();
    });
  });
});

const WINDOW_MENU_ID = "MENU_WIN";
const MENU_ID = "MENU_ID";
const SALES_ORDER = "Sales Order";
const ENTRY_NAME = "Entry";
const WINDOW_TYPE = "Window";

describe("toRecentItem (ETC-85)", () => {
  it("keeps the window id of a Window entry", () => {
    expect(toRecentItem({ id: WINDOW_MENU_ID, name: SALES_ORDER, type: WINDOW_TYPE, windowId: "143" })).toMatchObject({
      id: WINDOW_MENU_ID,
      name: SALES_ORDER,
      windowId: "143",
      type: WINDOW_TYPE,
    });
  });

  it("keeps the ids a process needs to be opened again, with the menu id as window id", () => {
    const entry = { id: "MENU_PROC", name: "Report", type: "ProcessDefinition", processDefinitionId: "PD1" };

    expect(toRecentItem(entry)).toMatchObject({ windowId: "MENU_PROC", processDefinitionId: "PD1" });
  });

  it("uses the menu id as window id of a Window entry without window", () => {
    expect(toRecentItem({ id: WINDOW_MENU_ID, name: SALES_ORDER, type: WINDOW_TYPE })).toMatchObject({
      windowId: WINDOW_MENU_ID,
    });
  });

  it("takes an entry without type as a window", () => {
    expect(toRecentItem({ id: MENU_ID, name: ENTRY_NAME })).toMatchObject({ type: WINDOW_TYPE, windowId: MENU_ID });
  });
});

describe("getRecentItemName", () => {
  const entry = { id: MENU_ID, name: ENTRY_NAME, _identifier: "Identifier" };

  it("prefers the translated name", () => {
    expect(getRecentItemName(entry, () => "Translated")).toBe("Translated");
  });

  it("falls back to the identifier, then to the name, then to nothing", () => {
    expect(getRecentItemName(entry)).toBe("Identifier");
    expect(getRecentItemName({ id: MENU_ID, name: ENTRY_NAME })).toBe(ENTRY_NAME);
    expect(getRecentItemName({ id: MENU_ID } as never)).toBe("");
  });
});
