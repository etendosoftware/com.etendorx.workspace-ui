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
  type DictionaryRow,
  type ModuleDictionary,
  findDefinition,
  findPendingMigrations,
  parseDictionaryTable,
  pendingOfModule,
  renderPending,
} from "../pendingMigrations";
import type { ClassicFile } from "../sources";

const MODULE = "com.acme.sales";
const PROCESS_ID = "P1";

const classicFile = (content: string, path = "js/acme.js"): ClassicFile => ({ module: MODULE, path, content });
const acme = (tables: ModuleDictionary["tables"]): ModuleDictionary => ({ module: MODULE, tables });
const processRow = (row: DictionaryRow): DictionaryRow => ({
  OBUIAPP_PROCESS_ID: PROCESS_ID,
  NAME: "Acme Process",
  ...row,
});
const onLoad = (name: string) => [acme({ OBUIAPP_PROCESS: [processRow({ ON_LOAD_FUNCTION: name })] })];

describe("parseDictionaryTable", () => {
  it("reads the active rows, with the values on several lines", () => {
    const xml = `<data>
<!--P1--><OBUIAPP_PROCESS>
<!--P1-->  <OBUIAPP_PROCESS_ID><![CDATA[P1]]></OBUIAPP_PROCESS_ID>
<!--P1-->  <DESCRIPTION><![CDATA[two
lines]]></DESCRIPTION>
<!--P1--></OBUIAPP_PROCESS>
<!--P2--><OBUIAPP_PROCESS>
<!--P2-->  <ISACTIVE><![CDATA[N]]></ISACTIVE>
<!--P2--></OBUIAPP_PROCESS>
</data>`;
    expect(parseDictionaryTable(xml, "OBUIAPP_PROCESS")).toEqual([
      { OBUIAPP_PROCESS_ID: "P1", DESCRIPTION: "two\nlines" },
    ]);
  });
});

describe("findDefinition", () => {
  const NAME = "OB.ACME.Invoice.onLoad";

  it.each([
    ["a full assignment", "OB.ACME.Invoice.onLoad = function (view) { run(); };"],
    ["a member of its namespace", "OB.ACME.Invoice = { other: 1, onLoad: function (view) { run(); } };"],
    ["a shorthand method", "OB.ACME.Invoice = { onLoad(view) { run(); } };"],
    ["a member set through a variable", "const ns = (OB.ACME.Invoice = {}); ns.onLoad = (view) => { run(); };"],
  ])("finds %s", (_, code) => {
    expect(findDefinition(code, NAME)).toContain("run()");
  });

  it.each([
    ["a call", "OB.ACME.Invoice.onLoad(view);"],
    ["a comparison", "if (OB.ACME.Invoice.onLoad === fn) {}"],
    ["the same member of another namespace", "OB.ACME.Invoice = { x: 1 }; OB.ACME.Order = { onLoad: function () {} };"],
    ["a longer name", "OB.ACME.Invoice.onLoadGrid = function () {};"],
  ])("does not take %s as the definition", (_, code) => {
    expect(findDefinition(code, NAME)).toBeUndefined();
  });

  it("stops at the end of the function", () => {
    const code = "OB.A.one = function () { if (x) { y(); } }; OB.A.two = function () { z(); };";
    expect(findDefinition(code, "OB.A.one")).not.toContain("z()");
  });
});

describe("findPendingMigrations", () => {
  const NAME = "OB.ACME.onLoad";
  const classic = (body: string) => [classicFile(`OB.ACME = {};\n${body}`)];
  const only = (body: string) => findPendingMigrations(onLoad(NAME), classic(body), []).processes[0].functions[0];

  it("lists a function until a newui file defines it", () => {
    const code = "OB.ACME.onLoad = function (view) {};";
    const pending = findPendingMigrations(onLoad(NAME), classic(code), []);
    expect(pending.processes).toEqual([
      expect.objectContaining({
        id: PROCESS_ID,
        name: "Acme Process",
        module: MODULE,
        effort: "direct",
        functions: [expect.objectContaining({ name: NAME, field: "On Load Function", file: `${MODULE}/js/acme.js` })],
      }),
    ]);

    const migrated = findPendingMigrations(onLoad(NAME), classic(code), [code]);
    expect(migrated).toEqual({ processes: [], notFound: [], windows: [], migrated: 1 });
  });

  it("does not count a commented function as migrated", () => {
    const code = "OB.ACME.onLoad = function (view) {};";
    expect(findPendingMigrations(onLoad(NAME), classic(code), [`// ${code}`]).processes).toHaveLength(1);
  });

  it("separates the names no file defines", () => {
    const report = findPendingMigrations(onLoad("OB.ACME.typo"), classic("OB.ACME.onLoad = function () {};"), []);
    expect(report.processes).toEqual([]);
    expect(report.notFound).toEqual([expect.objectContaining({ name: "OB.ACME.typo", process: "Acme Process" })]);
  });

  it("estimates the work of a function from what it and its helpers use", () => {
    expect(only("OB.ACME.onLoad = function (view) { view.refresh(); };").effort).toBe("direct");
    expect(only("OB.ACME.onLoad = function (view) { rows.find('id', 1); };")).toMatchObject({
      effort: "rewrite",
      methods: ["find"],
    });
    expect(
      only("function open() { isc.OBPopup.create({}); }\nOB.ACME.onLoad = function (view) { open(); };")
    ).toMatchObject({ effort: "component", classes: ["isc.OBPopup"] });
    expect(only("OB.ACME.onLoad = function (view) { document.createElement('div'); };").effort).toBe("component");
    expect(only("OB.ACME.onLoad = function (view) { view.unknownMember(); };")).toMatchObject({
      effort: "blocked",
      missingApis: ["view.unknownMember"],
    });
  });

  it("ignores the helpers a function does not reach, the state scripts keep and the styles of the skin", () => {
    expect(
      only(
        "function unused() { isc.OBPopup.create({}); }\n" +
          "OB.ACME.onLoad = function (view) { view.ready = true; if (view.ready) { use(OB.Styles.ACME.x); } };"
      ).effort
    ).toBe("direct");
  });

  it("asks only to drop the loading image of a prompt", () => {
    expect(only("OB.ACME.onLoad = function () { isc.showPrompt(isc.Canvas.imgHTML(src)); };")).toMatchObject({
      effort: "rewrite",
      methods: ["isc.Canvas.imgHTML"],
      classes: [],
    });
  });

  it("reads the handler of a manual process, whose view is the window, and not the class of the others", () => {
    const dictionary = (pattern: string) => [
      acme({ OBUIAPP_PROCESS: [processRow({ UIPATTERN: pattern, CLASSNAME: "OB.ACME.run" })] }),
    ];
    const files = classic("OB.ACME.run = function (params, view) { view.getProcessOwnerView(id); };");
    const [process] = findPendingMigrations(dictionary("M"), files, []).processes;
    expect(process.functions).toEqual([expect.objectContaining({ field: "Handler", effort: "direct" })]);
    expect(findPendingMigrations(dictionary("A"), files, []).processes).toEqual([]);
  });

  it("assigns the functions of a grid window to its process, and the rest to the windows", () => {
    const dictionary = [
      acme({
        OBUIAPP_PROCESS: [processRow({})],
        OBUIAPP_PARAMETER: [
          {
            NAME: "Lines",
            OBUIAPP_PROCESS_ID: PROCESS_ID,
            AD_REFERENCE_VALUE_ID: "R1",
            ONGRIDLOADFUNCTION: "OB.ACME.gridLoad",
          },
        ],
        OBUIAPP_REF_WINDOW: [{ AD_REFERENCE_ID: "R1", AD_WINDOW_ID: "W1" }],
        AD_TAB: [
          { AD_TAB_ID: "T1", AD_WINDOW_ID: "W1", NAME: "Grid", EM_OBUIAPP_SELECTION: "OB.ACME.select" },
          { AD_TAB_ID: "T2", AD_WINDOW_ID: "W2", NAME: "Header" },
        ],
        AD_FIELD: [
          { AD_TAB_ID: "T1", NAME: "Amount", EM_OBUIAPP_VALIDATOR: "OB.ACME.validate" },
          { AD_TAB_ID: "T2", NAME: "Currency", ONCHANGEFUNCTION: "OB.ACME.currency" },
        ],
      }),
    ];
    const names = ["gridLoad", "select", "validate", "currency"];
    const files = classic(names.map((name) => `OB.ACME.${name} = function () {};`).join("\n"));
    const report = findPendingMigrations(dictionary, files, []);
    expect(report.processes[0].functions.map(({ field, name }) => [field, name])).toEqual([
      ["On Grid Load Function (Lines)", "OB.ACME.gridLoad"],
      ["Selection Function (Grid)", "OB.ACME.select"],
      ["Validator (Amount)", "OB.ACME.validate"],
    ]);
    expect(report.windows).toEqual([
      { name: "OB.ACME.currency", field: "On Change Function (Currency)", module: MODULE },
    ]);
  });

  it("sorts the processes from the simplest to the most complex, and filters them by module", () => {
    const dictionary = [
      acme({
        OBUIAPP_PROCESS: [
          processRow({ OBUIAPP_PROCESS_ID: "popup", NAME: "Popup", ON_LOAD_FUNCTION: "OB.ACME.popup" }),
          processRow({ OBUIAPP_PROCESS_ID: "simple", NAME: "Simple", ON_LOAD_FUNCTION: "OB.ACME.simple" }),
        ],
      }),
    ];
    const files = classic("OB.ACME.popup = function () { isc.OBPopup.create({}); };\nOB.ACME.simple = function () {};");
    const report = findPendingMigrations(dictionary, files, []);
    expect(report.processes.map(({ id }) => id)).toEqual(["simple", "popup"]);
    expect(pendingOfModule(report, MODULE).processes).toHaveLength(2);
    expect(pendingOfModule(report, "com.other").processes).toHaveLength(0);

    const text = renderPending(report);
    expect(text.indexOf("DIRECT")).toBeLessThan(text.indexOf("COMPONENT"));
    expect(text).toContain("to rebuild: isc.OBPopup");
    expect(text).toContain("2 processes to migrate (2 functions)");
  });
});
