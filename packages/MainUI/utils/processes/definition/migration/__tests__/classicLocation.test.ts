import {
  classicNamesOf,
  findClassicDefinition,
  locateProcess,
} from "@/utils/processes/definition/migration/classicLocation";
import { collectProcessMigration } from "@/utils/processes/definition/migration/moduleFiles";
import {
  CHANGE_NAME,
  LOAD_NAME,
  MODULE,
  NO_RULES,
  reportProcess,
  reportValues,
} from "@/utils/processes/definition/migration/test-utils/migrationFixtures";

const OTHER_MODULE = "com.acme.other";
const REPORT_FILE = "js/acme-report.js";

const file = (module: string, path: string, content: string) => ({ module, path, content });

describe("findClassicDefinition", () => {
  it("finds a name assigned directly or defined in an object literal", () => {
    const assigned = file(MODULE, REPORT_FILE, `${LOAD_NAME} = function (view) {};`);
    const literal = file(MODULE, "js/literal.js", "OB.ACME.Report = {\n  organizationOnChange: function () {}\n};");

    expect(findClassicDefinition(LOAD_NAME, [assigned, literal])).toBe(assigned);
    expect(findClassicDefinition(CHANGE_NAME, [assigned, literal])).toBe(literal);
  });

  it("ignores comparisons, longer names and dangling names", () => {
    const files = [file(MODULE, REPORT_FILE, `if (${LOAD_NAME} === x) {}\nOB.ACME.Report.onLoadGrid = f;`)];

    expect(findClassicDefinition(LOAD_NAME, files)).toBeUndefined();
  });
});

describe("classicNamesOf", () => {
  it("lists the names of the process and its parameters", () => {
    expect(classicNamesOf(reportProcess())).toEqual([LOAD_NAME, CHANGE_NAME]);
  });
});

describe("locateProcess", () => {
  const migration = () => collectProcessMigration(reportProcess(), reportValues(), NO_RULES);

  it("prefers the Classic file of the module that owns the process", () => {
    const files = [
      file(OTHER_MODULE, "js/other.js", `${LOAD_NAME} = 1;`),
      file(MODULE, REPORT_FILE, `${LOAD_NAME} = function () {};`),
    ];

    expect(locateProcess(migration(), files)).toEqual({ module: MODULE, classicPath: REPORT_FILE });
  });

  it("follows a name implemented by another module", () => {
    const files = [file(OTHER_MODULE, "js/other.js", `${CHANGE_NAME} = function () {};`)];

    expect(locateProcess(migration(), files)).toEqual({ module: OTHER_MODULE, classicPath: "js/other.js" });
  });

  it("falls back to the module of the process when no Classic file defines its names", () => {
    expect(locateProcess(migration(), [])).toEqual({ module: MODULE });
  });
});
