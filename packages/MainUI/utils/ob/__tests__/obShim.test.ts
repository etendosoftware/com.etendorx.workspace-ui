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

import { installLocalStorageMock } from "@/utils/testUtils/localStorageMock";
import { createOBShim } from "../obShim";
import { persistPreference } from "@/utils/preferences/persistPreference";
import { hasNewUiSignature } from "@/utils/processes/definition/registryNames";

jest.mock("@/utils/preferences/persistPreference", () => ({
  persistPreference: jest.fn((key: string, value: string, windowId?: string) => {
    const store = jest.requireActual("@/utils/propertyStore");
    store.setStoredPreference(store.buildPreferenceKey(key, windowId), value);
  }),
}));

const PREF_KEY = "UomManagement";

describe("createOBShim", () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it("composes every OB namespace", () => {
    const ob = createOBShim();
    expect(ob.PropertyStore).toBeDefined();
    expect(ob.I18N).toBeDefined();
    expect(ob.Format).toBeDefined();
    expect(typeof ob.Utilities.Number.JSToOBMasked).toBe("function");
    expect(typeof ob.Utilities.Action.set).toBe("function");
    expect(typeof ob.Utilities.generateRandomString).toBe("function");
    expect(ob.Styles.MessageBar).toBeDefined();
  });

  it("exposes the classic OB.Constants identifiers and builds a compound field key", () => {
    const ob = createOBShim();
    expect(ob.Constants.FIELDSEPARATOR).toBe("$");
    expect(ob.Constants.IDENTIFIER).toBe("_identifier");
    expect(`currency${ob.Constants.FIELDSEPARATOR}${ob.Constants.IDENTIFIER}`).toBe("currency$_identifier");
  });

  it("exposes the classic OB.MessageBar.TYPE_* severity constants", () => {
    const ob = createOBShim();
    expect(ob.MessageBar.TYPE_INFO).toBe("info");
    expect(ob.MessageBar.TYPE_SUCCESS).toBe("success");
    expect(ob.MessageBar.TYPE_WARNING).toBe("warning");
    expect(ob.MessageBar.TYPE_ERROR).toBe("error");
  });

  it("wires I18N.getLabel to the injected resolver", () => {
    const ob = createOBShim({ getLabel: (key) => (key === "Greet" ? "Hi %0" : key) });
    expect(ob.I18N.getLabel("Greet", ["Sam"])).toBe("Hi Sam");
  });

  it("derives Format defaults from the regional settings of the browser, not from the language", () => {
    expect(createOBShim({ language: "es_ES" }).Format.defaultDecimalSymbol).toBe(".");
    const languages = jest.spyOn(window.navigator, "languages", "get").mockReturnValue(["es-ES"]);
    try {
      expect(createOBShim({ language: "en_US" }).Format.defaultDecimalSymbol).toBe(",");
    } finally {
      languages.mockRestore();
    }
  });

  it("exposes OB.User mapped from the injected session user", () => {
    const ob = createOBShim({ user: { id: "100", name: "Admin Admin", username: "admin" } });
    expect(ob.User).toEqual({ id: "100", name: "Admin Admin", userName: "admin" });
  });

  it("defaults OB.User to empty strings when no user is injected", () => {
    expect(createOBShim().User).toEqual({ id: "", name: "", userName: "" });
  });

  it("reads and writes a single preference via PropertyStore", () => {
    const ob = createOBShim();
    ob.PropertyStore.set(PREF_KEY, "Y");
    expect(ob.PropertyStore.get(PREF_KEY)).toBe("Y");
  });

  describe("PropertyStore.set as classic", () => {
    const WINDOW_ID = "143";

    it("saves the preference in the server under its window", () => {
      const ob = createOBShim();
      ob.PropertyStore.set(PREF_KEY, "N", WINDOW_ID);

      expect(persistPreference).toHaveBeenCalledWith(PREF_KEY, "N", WINDOW_ID);
      expect(ob.PropertyStore.get(PREF_KEY, WINDOW_ID)).toBe("N");
    });

    it("keeps the preference in the session only with noSetInServer", () => {
      const ob = createOBShim();
      (persistPreference as jest.Mock).mockClear();
      ob.PropertyStore.set(PREF_KEY, "N", WINDOW_ID, true);

      expect(persistPreference).not.toHaveBeenCalled();
      expect(ob.PropertyStore.get(PREF_KEY, WINDOW_ID)).toBe("N");
      expect(ob.PropertyStore.get(PREF_KEY)).toBeUndefined();
    });
  });

  describe("PropertyStore window scoping", () => {
    const WINDOW_ID = "86F0B1EB";
    const SCOPED_KEY = `${PREF_KEY}_${WINDOW_ID}`;

    it("resolves the window-scoped key when a window id is passed to get", () => {
      const ob = createOBShim();
      ob.PropertyStore.set(PREF_KEY, "N");
      ob.PropertyStore.set(SCOPED_KEY, "Y");

      expect(ob.PropertyStore.get(PREF_KEY, WINDOW_ID)).toBe("Y");
    });

    it("uses the shim's own window id when get receives none", () => {
      const ob = createOBShim({ windowId: WINDOW_ID });
      ob.PropertyStore.set(PREF_KEY, "N");
      ob.PropertyStore.set(SCOPED_KEY, "Y");

      expect(ob.PropertyStore.get(PREF_KEY)).toBe("Y");
    });

    it("lets an explicit window id override the shim's own", () => {
      const ob = createOBShim({ windowId: "otherWindow" });
      ob.PropertyStore.set(SCOPED_KEY, "Y");

      expect(ob.PropertyStore.get(PREF_KEY, WINDOW_ID)).toBe("Y");
    });

    it("falls back to the global key when no window-scoped entry exists", () => {
      const ob = createOBShim({ windowId: WINDOW_ID });
      ob.PropertyStore.set(PREF_KEY, "Y");

      expect(ob.PropertyStore.get(PREF_KEY)).toBe("Y");
    });

    it("reads only the global key when neither the shim nor the call carries a window id", () => {
      const ob = createOBShim();
      ob.PropertyStore.set(SCOPED_KEY, "Y");

      expect(ob.PropertyStore.get(PREF_KEY)).toBeUndefined();
    });
  });

  it("shares the action registry across calls on the same instance", () => {
    const ob = createOBShim();
    ob.Utilities.Action.set("a", () => "done");
    expect(ob.Utilities.Action.execute("a")).toBe("done");
  });

  it("routes executeJSON built-ins through the injected dispatchBuiltinAction", () => {
    const dispatchBuiltinAction = jest.fn(() => true);
    const ob = createOBShim({ dispatchBuiltinAction });
    ob.Utilities.Action.executeJSON([{ refreshGrid: {} }]);
    expect(dispatchBuiltinAction).toHaveBeenCalledWith("refreshGrid", {});
  });

  it("tolerates module-namespace writes (OB.APRM = {})", () => {
    const ob = createOBShim();
    ob.APRM = {};
    (ob.APRM as Record<string, unknown>).MatchStatement = { ready: true };
    expect((ob.APRM as Record<string, { ready: boolean }>).MatchStatement.ready).toBe(true);
  });

  it("exposes OB.NewUI.newUiSignature, which returns the same function marked", () => {
    const fn = () => "done";
    const ob = createOBShim();
    expect(ob.NewUI.newUiSignature(fn)).toBe(fn);
    expect(hasNewUiSignature(fn)).toBe(true);
  });

  it("exposes every Classic OB.Constants value", () => {
    const { Constants } = createOBShim();
    expect(Constants).toMatchObject({ ID: "id", SUCCESS: "success", ERROR: "error", FIELDSEPARATOR: "$" });
  });

  it("builds Classic URLs from the configured Classic host", () => {
    const ob = createOBShim({ classicHost: "https://erp.example.com/etendo" });
    expect(ob.Application.contextUrl).toBe("https://erp.example.com/etendo/");
    expect(ob.Utilities.getLocationUrlWithoutFragment()).toBe("https://erp.example.com/etendo/");
  });

  it("uses the page address without its fragment when no Classic host is configured", () => {
    expect(createOBShim().Utilities.getLocationUrlWithoutFragment()).toBe(window.location.href.split("#")[0]);
  });

  it("escapes the XML special characters", () => {
    expect(createOBShim().Utilities.encodeXMLEscape(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;"
    );
    expect(createOBShim().Utilities.encodeXMLEscape(null)).toBe("");
  });

  it("gives each OB its own OB.OnChangeRegistry", () => {
    const first = createOBShim();
    first.OnChangeRegistry.register("P", "field", jest.fn());
    expect(first.OnChangeRegistry.hasOnChange("P", "field")).toBe(true);
    expect(createOBShim().OnChangeRegistry.hasOnChange("P", "field")).toBe(false);
  });

  it("treats TestRegistry.register as a no-op", () => {
    expect(() => createOBShim().TestRegistry.register("x", {})).not.toThrow();
  });

  it("returns a Datasource façade whose fetchData throws when built without a transport", () => {
    const ds = createOBShim().Datasource.create({ dataURL: "/a/b/MyEntity" });
    expect(() => ds.fetchData({})).toThrow(/requires a fetchDatasource dependency/);
  });

  it("routes Datasource.create(...).fetchData through the injected fetchDatasource", async () => {
    const rows = [{ id: 1 }];
    const fetchDatasource = jest.fn().mockResolvedValue({
      data: { response: { status: 0, data: rows, totalRows: 1 } },
    });
    const callback = jest.fn();
    const ob = createOBShim({ fetchDatasource });

    ob.Datasource.create({ dataURL: "/a/b/MyEntity" }).fetchData({}, callback);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchDatasource).toHaveBeenCalledWith("MyEntity", expect.objectContaining({ _operationType: "fetch" }));
    expect(callback).toHaveBeenCalledWith({ status: 0, totalRows: 1 }, rows, { criteria: {} });
  });

  it("throws from RemoteCallManager.call when built without a remoteCall transport", () => {
    expect(() => createOBShim().RemoteCallManager.call("handler")).toThrow(/requires a remoteCall dependency/);
  });

  it("routes RemoteCallManager.call through the injected remoteCall", async () => {
    const remoteCall = jest.fn().mockResolvedValue({ data: { ok: true } });
    const callback = jest.fn();
    const ob = createOBShim({ remoteCall });

    ob.RemoteCallManager.call("handler", { a: 1 }, {}, callback);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(remoteCall).toHaveBeenCalledWith("handler", { a: 1 }, {});
    expect(callback).toHaveBeenCalledWith({ status: 0 }, { ok: true }, { clientContext: undefined });
  });
});
