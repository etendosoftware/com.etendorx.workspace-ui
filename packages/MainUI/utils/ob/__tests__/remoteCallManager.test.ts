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

import { createRemoteCallManager, encodeRequestParams, withNullsForUndefined } from "../remoteCallManager";

const HANDLER = "org.openbravo.test.SomeActionHandler";

/** Resolves after pending microtasks/timers so the call's callback has run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createRemoteCallManager", () => {
  it("invokes the callback with status 0, the parsed data and the caller context on success", async () => {
    const remoteCall = jest.fn().mockResolvedValue({ data: { x: 1 } });
    const callback = jest.fn();
    const callerContext = { from: "test" };

    createRemoteCallManager({ remoteCall }).call(HANDLER, { a: 1 }, {}, callback, callerContext);
    await flush();

    expect(remoteCall).toHaveBeenCalledWith(HANDLER, { a: 1 }, {});
    expect(callback).toHaveBeenCalledWith({ status: 0 }, { x: 1 }, { clientContext: callerContext });
  });

  it("invokes the callback with a negative status on a transport failure", async () => {
    const remoteCall = jest.fn().mockRejectedValue(new Error("network"));
    const callback = jest.fn();

    createRemoteCallManager({ remoteCall }).call(HANDLER, {}, {}, callback);
    await flush();

    expect(callback).toHaveBeenCalledWith({ status: -1 }, null, { clientContext: undefined });
  });

  it("routes a transport failure to errorCallback (not callback) when one is provided", async () => {
    const remoteCall = jest.fn().mockRejectedValue(new Error("network"));
    const callback = jest.fn();
    const errorCallback = jest.fn();

    createRemoteCallManager({ remoteCall }).call(HANDLER, {}, {}, callback, undefined, errorCallback);
    await flush();

    expect(callback).not.toHaveBeenCalled();
    expect(errorCallback).toHaveBeenCalledWith({ status: -1 }, null, { clientContext: undefined });
  });

  it("sends an empty object to remoteCall when data is omitted", async () => {
    const remoteCall = jest.fn().mockResolvedValue({ data: null });

    createRemoteCallManager({ remoteCall }).call(HANDLER);
    await flush();

    expect(remoteCall).toHaveBeenCalledWith(HANDLER, {}, {});
  });

  it("forwards the classic requestParams as encoded query parameters", async () => {
    const remoteCall = jest.fn().mockResolvedValue({ data: null });

    createRemoteCallManager({ remoteCall }).call(HANDLER, {}, { context: { id: "A1" }, executeMatching: false });
    await flush();

    expect(remoteCall).toHaveBeenCalledWith(HANDLER, {}, { context: '{"id":"A1"}', executeMatching: "false" });
  });

  it("throws a traceable error when built without a remoteCall transport", () => {
    expect(() => createRemoteCallManager({}).call(HANDLER, {}, {}, jest.fn())).toThrow(
      /requires a remoteCall dependency/
    );
  });
});

describe("encodeRequestParams", () => {
  it("keeps strings and JSON-encodes every other value, as classic SmartClient does", () => {
    expect(encodeRequestParams({ name: "x", flag: true, count: 2, context: { a: 1 }, ids: ["1", "2"] })).toEqual({
      name: "x",
      flag: "true",
      count: "2",
      context: '{"a":1}',
      ids: '["1","2"]',
    });
  });

  it("skips null/undefined values and the reserved _action key", () => {
    expect(encodeRequestParams({ _action: "other", empty: null, missing: undefined, kept: "" })).toEqual({ kept: "" });
  });

  it.each([undefined, null, "text", 3, ["a"]])("returns no parameters for a non-object (%p)", (value) => {
    expect(encodeRequestParams(value)).toEqual({});
  });
});

describe("withNullsForUndefined", () => {
  it("sends every undefined value of plain objects and arrays as null, leaving the rest", () => {
    const date = new Date(0);
    expect(withNullsForUndefined({ a: undefined, b: [1, undefined], c: { d: undefined }, e: date, f: 0 })).toEqual({
      a: null,
      b: [1, null],
      c: { d: null },
      e: date,
      f: 0,
    });
  });

  it("is applied to the data of a call", async () => {
    const remoteCall = jest.fn().mockResolvedValue({ data: {} });
    createRemoteCallManager({ remoteCall }).call("com.acme.Handler", { strDescription: undefined });
    expect(remoteCall).toHaveBeenCalledWith("com.acme.Handler", { strDescription: null }, expect.anything());
  });

  it("sends a value that contains itself once, its inner occurrences as a back reference", () => {
    const view: Record<string, unknown> = { id: "V-1" };
    view.theForm = { view };
    const rows = [{ id: "R-1" }];

    expect(withNullsForUndefined({ _params: { id: "E-1", _processView: view }, rows, again: rows })).toEqual({
      _params: { id: "E-1", _processView: { id: "V-1", theForm: { view: "$$BACKREF$$:$._params._processView" } } },
      rows: [{ id: "R-1" }],
      again: [{ id: "R-1" }],
    });
  });

  it("leaves out a member whose getter throws", () => {
    const view = {
      id: "V-1",
      get notOffered(): unknown {
        throw new Error("notOffered is not implemented yet");
      },
    };
    expect(withNullsForUndefined({ view })).toEqual({ view: { id: "V-1" } });
  });

  it("sends the call when its data carries a view that refers to itself", () => {
    const remoteCall = jest.fn().mockResolvedValue({ data: {} });
    const view: Record<string, unknown> = { id: "V-1" };
    view.parentElement = { view };
    createRemoteCallManager({ remoteCall }).call("com.acme.Handler", { _params: { _processView: view } });
    expect(remoteCall).toHaveBeenCalledWith(
      "com.acme.Handler",
      { _params: { _processView: { id: "V-1", parentElement: { view: "$$BACKREF$$:$._params._processView" } } } },
      expect.anything()
    );
  });
});
