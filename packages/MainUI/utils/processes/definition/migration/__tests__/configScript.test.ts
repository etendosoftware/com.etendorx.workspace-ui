import {
  mergeValues,
  parseConfigScript,
  parseSourceData,
  valueKey,
} from "@/utils/processes/definition/migration/configScript";

const ONLOAD = "EM_ETMETA_ONLOAD";
const ONPROCESS = "EM_ETMETA_ONPROCESS";
const PROCESS_ID = "71E00A0E964E43AE81C5AFBCDCA5F87C";
const OTHER_ID = "8DF818E471394C01A6546A4AB7F5E529";
const COLUMNS = new Set([ONLOAD, ONPROCESS]);

const change = (column: string, id: string, newValue: string) =>
  `<columnDataChange tablename="OBUIAPP_PROCESS" columnname="${column}" pkRow="${id}">
      <oldValue/>
      ${newValue}
    </columnDataChange>`;

describe("parseConfigScript", () => {
  it("reads the new value of the kept columns, joining split CDATA sections", () => {
    const xml = `<vector>
      ${change(ONLOAD, PROCESS_ID, "<newValue><![CDATA[() => 'a]]]]><![CDATA[>b']]></newValue>")}
      ${change("EM_ETMETA_ICON", PROCESS_ID, "<newValue><![CDATA[icon]]></newValue>")}
      ${change(ONPROCESS, OTHER_ID, "<newValue/>")}
    </vector>`;

    expect(parseConfigScript(xml, COLUMNS)).toEqual([
      { column: ONLOAD, recordId: PROCESS_ID, value: "() => 'a]]>b'" },
      { column: ONPROCESS, recordId: OTHER_ID, value: "" },
    ]);
  });
});

describe("parseSourceData", () => {
  it("reads the columns of every record from its commented lines", () => {
    const xml = `<!--${PROCESS_ID}-->  <${ONLOAD}><![CDATA[async () => {
  return 1;
}]]></${ONLOAD}>
<!--${OTHER_ID}-->  <NAME><![CDATA[Other]]></NAME>`;

    expect(parseSourceData(xml, COLUMNS)).toEqual([
      { column: ONLOAD, recordId: PROCESS_ID, value: "async () => {\n  return 1;\n}" },
    ]);
  });
});

describe("mergeValues", () => {
  it("lets a later source win, also when it clears the value", () => {
    const merged = mergeValues(
      [{ column: ONLOAD, recordId: PROCESS_ID, value: "module data" }],
      [{ column: ONLOAD, recordId: PROCESS_ID, value: "" }]
    );
    expect(merged.get(valueKey(ONLOAD, PROCESS_ID))).toBe("");
  });
});
