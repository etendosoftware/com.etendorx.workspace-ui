import type { ProcessSelectorContext } from "@/hooks/types";
import type { Tab } from "@workspaceui/api-client/src/api/types";
import { buildProcessSelectorOverlay, buildSelectorRecordValues } from "../useTableDirDatasource";

const FIELD_ID = "F572144B1ABF4C31B971DC0B0108F91B";
const PROCESS_ID = "60F1E2DEB1B544908CDD4CF99ACA80EB";
const COLUMN_NAME = "payment_method";

const baseField = {
  id: FIELD_ID,
  hqlName: COLUMN_NAME,
  columnName: COLUMN_NAME,
  name: "Payment Method",
} as any;

describe("buildProcessSelectorOverlay", () => {
  it("forwards raw process-parameter keys verbatim", () => {
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: {
        payment_method: "X",
        received_in: true,
        paid_out: false,
        ad_org_id: "0",
      },
    });

    expect(overlay.payment_method).toBe("X");
    expect(overlay.received_in).toBe(true);
    expect(overlay.paid_out).toBe(false);
    expect(overlay.ad_org_id).toBe("0");
  });

  it("adds the four meta keys Classic emits in prepareDSRequest", () => {
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: {},
    });

    expect(overlay._processDefinitionId).toBe(PROCESS_ID);
    expect(overlay._selectorFieldId).toBe(FIELD_ID);
    expect(overlay.columnName).toBe(COLUMN_NAME);
    expect(overlay.IsSelectorItem).toBe(true);
  });

  it("derives _org and inpadOrgId from ad_org_id when present", () => {
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: { ad_org_id: "0" },
    });

    expect(overlay._org).toBe("0");
    expect(overlay.inpadOrgId).toBe("0");
  });

  it("omits _org / inpadOrgId when ad_org_id is missing", () => {
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: { payment_method: "X" },
    });

    expect(overlay).not.toHaveProperty("_org");
    expect(overlay).not.toHaveProperty("inpadOrgId");
  });

  it("omits _org / inpadOrgId when ad_org_id is an empty string", () => {
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: { ad_org_id: "" },
    });

    expect(overlay).not.toHaveProperty("_org");
    expect(overlay).not.toHaveProperty("inpadOrgId");
  });

  it("prefers field.columnName (dBColumnName) over field.hqlName (display name) for columnName meta key", () => {
    // ProcessParameterMapper assigns the display name to `field.hqlName` and
    // the dBColumnName to `field.columnName`. Classic always sends the raw
    // dBColumnName, so the overlay must too.
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: {},
    });
    expect(overlay.columnName).toBe(COLUMN_NAME);
  });

  it("falls back to hqlName when columnName is absent", () => {
    const fieldWithoutDbColumn = {
      id: FIELD_ID,
      hqlName: "fallback_hql",
      columnName: undefined,
      name: "Whatever",
    } as any;
    const overlay = buildProcessSelectorOverlay(fieldWithoutDbColumn, {
      processId: PROCESS_ID,
      values: {},
    });

    expect(overlay.columnName).toBe("fallback_hql");
  });

  it("uses field.name when both columnName and hqlName are absent", () => {
    const fieldOnlyName = {
      id: FIELD_ID,
      hqlName: undefined,
      columnName: undefined,
      name: "Only Name",
    } as any;
    const overlay = buildProcessSelectorOverlay(fieldOnlyName, {
      processId: PROCESS_ID,
      values: {},
    });

    expect(overlay.columnName).toBe("Only Name");
  });

  it("lets meta keys win over user-supplied collisions with the same name", () => {
    // Defensive check: if the form ever has a field literally named
    // `_processDefinitionId`, the meta key must override it.
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: { _processDefinitionId: "SHOULD_NOT_LEAK" } as any,
    });

    expect(overlay._processDefinitionId).toBe(PROCESS_ID);
  });

  it("reads the values when the request is built, not the render snapshot", () => {
    // A script sets a value and asks for the options in the same run (Add Payment onLoad: the defaults set
    // issotrx=true, then checkSingleActionAvailable fetches document_action before the next render).
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: { issotrx: false, ad_org_id: "OLD" },
      getValues: () => ({ issotrx: true, ad_org_id: "NEW" }),
    });

    expect(overlay.issotrx).toBe(true);
    expect(overlay._org).toBe("NEW");
    expect(overlay.inpadOrgId).toBe("NEW");
  });

  it("falls back to the snapshot when no live reader is given", () => {
    const overlay = buildProcessSelectorOverlay(baseField, {
      processId: PROCESS_ID,
      values: { issotrx: false },
    });

    expect(overlay.issotrx).toBe(false);
  });

  describe("with the record the process was opened from (ETC-95)", () => {
    const RECORD_ORG = "RECORD-ORG";
    const PROCESS_ORG = "PROCESS-ORG";
    const recordValues = { inpadOrgId: RECORD_ORG, inpcCurrencyId: "EUR" };

    const buildOverlay = (context: Partial<ProcessSelectorContext>) =>
      buildProcessSelectorOverlay(baseField, { processId: PROCESS_ID, values: {}, ...context });

    it.each([
      ["another organization is chosen", { ad_org_id: PROCESS_ORG }],
      ["the organization is cleared", { ad_org_id: "" }],
      ["the process has no organization parameter", {}],
    ])("uses the organization of the record when %s", (_case, values) => {
      const overlay = buildOverlay({ values, recordValues });

      expect(overlay).toEqual(expect.objectContaining({ ...values, _org: RECORD_ORG, inpadOrgId: RECORD_ORG }));
      expect(overlay).not.toHaveProperty("_calculateOrgs");
    });

    it("sends the values of the record next to the ones of the process", () => {
      const overlay = buildOverlay({ values: { c_currency_id: "USD" }, recordValues });

      expect(overlay.inpcCurrencyId).toBe("EUR");
      expect(overlay.c_currency_id).toBe("USD");
    });

    it("falls back to ad_org_id when the record has no organization", () => {
      const overlay = buildOverlay({ values: { ad_org_id: PROCESS_ORG }, recordValues: { inpadOrgId: "" } });

      expect(overlay._org).toBe(PROCESS_ORG);
      expect(overlay.inpadOrgId).toBe(PROCESS_ORG);
    });

    it("sends the values of the record in the classic format", () => {
      const overlay = buildOverlay({ recordValues: { ...recordValues, inpprocessed: true, inpdescription: null } });

      expect(overlay.inpprocessed).toBe("Y");
      expect(overlay.inpdescription).toBe("null");
    });

    it("asks for the organizations of the role when several records are selected", () => {
      const overlay = buildOverlay({ values: { ad_org_id: PROCESS_ORG }, recordValues, hasMultipleRecords: true });

      expect(overlay._calculateOrgs).toBe(true);
      expect(overlay._org).toBeUndefined();
      expect(overlay.inpadOrgId).toBe(RECORD_ORG);
    });

    it("sends the same request as before when there is no record", () => {
      const values = { ad_org_id: PROCESS_ORG, payment_method: "X" };

      expect(buildOverlay({ values, recordValues: {}, hasMultipleRecords: false })).toEqual(buildOverlay({ values }));
    });
  });
});

describe("buildSelectorRecordValues", () => {
  const ACCOUNT_ID = "ACCOUNT-1";
  const accountTab = {
    entityName: "FIN_Financial_Account",
    fields: {
      id: {
        columnName: "Fin_Financial_Account_ID",
        inputName: "inpfinFinancialAccountId",
        column: { keyColumn: true },
      },
    },
  } as unknown as Tab;

  it("keeps the input values and adds the id of the record by the name of its key column", () => {
    const recordValues = { inpfinFinancialAccountId: ACCOUNT_ID, inpadOrgId: "ORG-1", description: "Note" };

    expect(buildSelectorRecordValues(recordValues, accountTab)).toEqual({
      inpfinFinancialAccountId: ACCOUNT_ID,
      inpadOrgId: "ORG-1",
      Fin_Financial_Account_ID: ACCOUNT_ID,
    });
  });

  it("takes the id of the record when its tab does not expose the key column", () => {
    const tab = { entityName: "FIN_Financial_Account", fields: {} } as unknown as Tab;

    expect(buildSelectorRecordValues({ id: ACCOUNT_ID }, tab)).toEqual({ FIN_Financial_Account_ID: ACCOUNT_ID });
  });

  it("adds no id without a tab or without a record", () => {
    expect(buildSelectorRecordValues({ inpadOrgId: "ORG-1" })).toEqual({ inpadOrgId: "ORG-1" });
    expect(buildSelectorRecordValues({}, accountTab)).toEqual({});
    expect(buildSelectorRecordValues(undefined, accountTab)).toEqual({});
  });
});
