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

import { createMockField, createMockTab } from "@/utils/tests/mockHelpers";
import {
  buildAncestorsContext,
  buildSourceView,
  byEntityProperty,
  rootSelectedRecord,
  withoutDisplayData,
} from "../sourceView";

const RECORD_ID = "FA-1";
const KEY_COLUMN = "Fin_Financial_Account_ID";
const KEY_INPUT = "inpfinFinancialAccountId";

const tab = createMockTab({
  id: "2845D761A8394468BD3BA4710AA888D4",
  window: "94EAA455D2644E04AB25D93BE5157B6D",
  table: "B129E53BC0E747879F7BA17F0AECEC32",
  entityName: "FIN_Financial_Account",
  fields: {
    id: createMockField({ hqlName: "id", columnName: KEY_COLUMN, inputName: KEY_INPUT }),
  },
});

describe("buildSourceView", () => {
  it.each([undefined, null])("returns undefined when there is no launching tab (%p)", (missingTab) => {
    expect(buildSourceView(missingTab, { id: RECORD_ID })).toBeUndefined();
  });

  it("keeps every property of the launching tab", () => {
    expect(buildSourceView(tab, { id: RECORD_ID })).toEqual(expect.objectContaining(tab));
  });

  it("exposes the classic context of the selected record, keyed by the key column name", () => {
    const context = buildSourceView(tab, { id: RECORD_ID })?.getContextInfo();

    expect(context).toEqual(
      expect.objectContaining({
        [KEY_COLUMN]: RECORD_ID,
        [KEY_INPUT]: RECORD_ID,
        inpKeyName: KEY_INPUT,
        keyColumnName: KEY_COLUMN,
        inpTabId: tab.id,
        inpwindowId: tab.window,
        inpTableId: tab.table,
      })
    );
  });

  it("adds the auxiliary inputs of the record after its values, as Classic adds the form's auxInputs", () => {
    const context = buildSourceView(
      tab,
      { id: RECORD_ID },
      { ReturnLocator: "BIN-1", [KEY_INPUT]: "AUX" }
    )?.getContextInfo();

    expect(context).toEqual(expect.objectContaining({ ReturnLocator: "BIN-1", [KEY_INPUT]: "AUX", inpTabId: tab.id }));
  });

  it("builds the context without a selected record", () => {
    const context = buildSourceView(tab, null)?.getContextInfo();

    expect(context).toEqual(expect.objectContaining({ inpTabId: tab.id, keyColumnName: KEY_COLUMN }));
  });

  it("leaves out the display data of the record, as Classic: the context travels in the request URL", () => {
    const record = {
      id: RECORD_ID,
      _identifier: "Cuenta de Banco - EUR",
      _entityName: "FIN_Financial_Account",
      $ref: `FIN_Financial_Account/${RECORD_ID}`,
      recordTime: 1796750640488,
      _computedColumns: RECORD_ID,
      currency$_identifier: "EUR",
      type$_entries: [{ id: "B", label: "Bank" }],
      DRAFTRECONCILIATION: "R-1",
      HasTransaction: 1262,
    };

    const context = buildSourceView(tab, record)?.getContextInfo() ?? {};

    for (const key of [
      "_identifier",
      "_entityName",
      "$ref",
      "_computedColumns",
      "currency$_identifier",
      "type$_entries",
    ]) {
      expect(context).not.toHaveProperty([key]);
    }
    expect(context).not.toHaveProperty("recordTime");
    expect(context).toEqual(
      expect.objectContaining({ [KEY_COLUMN]: RECORD_ID, DRAFTRECONCILIATION: "R-1", HasTransaction: 1262 })
    );
  });
});

describe("withoutDisplayData", () => {
  it.each([
    ["an identifier", "businessPartner$_identifier"],
    ["the list entries of a field", "type$_entries"],
    ["the record identifier", "_identifier"],
    ["the entity name", "_entityName"],
    ["the record reference", "$ref"],
  ])("drops %s", (_label, key) => {
    expect(withoutDisplayData({ [key]: "x", inpname: "Bank" })).toEqual({ inpname: "Bank" });
  });

  it.each(["$Element_BP", "$IsAcctDimCentrally", "inpcCurrencyId", "HasTransaction"])(
    "keeps the context value %s",
    (key) => {
      expect(withoutDisplayData({ [key]: "Y" })).toEqual({ [key]: "Y" });
    }
  );
});

describe("context of the tabs above the launching one (Classic parentView.getContextInfo)", () => {
  const invoiceTab = createMockTab({
    id: "263",
    window: "167",
    table: "318",
    entityName: "Invoice",
    fields: {
      id: createMockField({ hqlName: "id", columnName: "C_Invoice_ID", inputName: "inpcInvoiceId" }),
      grandTotalAmount: createMockField({
        hqlName: "grandTotalAmount",
        columnName: "GrandTotal",
        inputName: "inpgrandtotal",
      }),
      description: createMockField({ hqlName: "description", columnName: "Description", inputName: "inpdescription" }),
    },
  });
  const rootTab = createMockTab({
    id: "ROOT",
    window: "167",
    table: "T-ROOT",
    entityName: "Root",
    fields: {
      description: createMockField({ hqlName: "description", columnName: "Description", inputName: "inpdescription" }),
    },
  });
  const invoice = { tab: invoiceTab, values: { id: "INV-1", grandTotalAmount: 370.26, description: "invoice" } };
  const root = { tab: rootTab, values: { id: "ROOT-1", description: "root" } };

  it("adds the values of the parent tab to the launching tab's context", () => {
    const context = buildSourceView(tab, { id: RECORD_ID }, undefined, [invoice])?.getContextInfo() ?? {};

    expect(context).toEqual(expect.objectContaining({ inpgrandtotal: 370.26, [KEY_INPUT]: RECORD_ID }));
  });

  it("never lets a parent value override the launching tab's own", () => {
    const parent = { tab: invoiceTab, values: { id: "INV-1" }, auxiliaryInputs: { [KEY_INPUT]: "PARENT" } };

    const context = buildSourceView(tab, { id: RECORD_ID }, undefined, [parent])?.getContextInfo() ?? {};

    expect(context[KEY_INPUT]).toBe(RECORD_ID);
  });

  it("merges from the root down, so the closest tab wins", () => {
    expect(buildAncestorsContext([invoice, root]).inpdescription).toBe("invoice");
  });

  it("skips a tab with no selected record and gives nothing without ancestors", () => {
    expect(buildAncestorsContext([{ tab: invoiceTab }])).toEqual({});
    expect(buildAncestorsContext(undefined)).toEqual({});
  });

  it("gives the record selected in the root tab of the chain, or null", () => {
    expect(rootSelectedRecord([{ tab }, invoice])).toEqual(invoice.values);
    expect(rootSelectedRecord([{ tab: invoiceTab }])).toBeNull();
    expect(rootSelectedRecord(undefined)).toBeNull();
  });
});

describe("context keyed by entity property (Classic getContextInfo with classicMode false)", () => {
  const lineTab = createMockTab({
    id: "291",
    window: "183",
    table: "333",
    entityName: "InvoiceLine",
    fields: {
      id: createMockField({ hqlName: "id", columnName: "C_InvoiceLine_ID", inputName: "inpcInvoicelineId" }),
      lineNetAmount: createMockField({
        hqlName: "lineNetAmount",
        columnName: "LineNetAmt",
        inputName: "inplinenetamt",
      }),
    },
  });
  const invoiceTab = createMockTab({ id: "290", window: "183", table: "318", entityName: "Invoice", fields: {} });
  const line = { id: "L-1", lineNetAmount: 100, product$_identifier: "Transport" };

  it("keys the record values as @Entity.property@ and keeps the auxiliary inputs by name", () => {
    const view = buildSourceView(lineTab, line, { LC_MATCHED: "N" }, [
      { tab: invoiceTab, values: { id: "INV-1", grandTotalAmount: 100 } },
    ]);

    const context = view?.getContextInfo(false, false, false, true) ?? {};

    expect(context).toEqual(
      expect.objectContaining({
        "@InvoiceLine.lineNetAmount@": 100,
        "@InvoiceLine.id@": "L-1",
        "@Invoice.grandTotalAmount@": 100,
        LC_MATCHED: "N",
      })
    );
    expect(context).not.toHaveProperty("inplinenetamt");
    expect(context).not.toHaveProperty(["@InvoiceLine.product$_identifier@"]);
  });

  it("keeps the input names in classic mode and when the mode is not given", () => {
    const view = buildSourceView(lineTab, line);

    expect(view?.getContextInfo()).toEqual(expect.objectContaining({ inplinenetamt: 100 }));
    expect(view?.getContextInfo(false, true)).toEqual(expect.objectContaining({ inplinenetamt: 100 }));
  });

  it("gives no entity keys without a record", () => {
    expect(byEntityProperty(lineTab, null)).toEqual({});
  });
});
