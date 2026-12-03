import { valueKey } from "@/utils/processes/definition/migration/configScript";
import {
  checkEquivalence,
  findDuplicateNames,
  loadModuleSources,
  normalizeCode,
} from "@/utils/processes/definition/migration/equivalence";
import {
  collectProcessMigration,
  dedupeSharedNames,
  renderModuleFile,
} from "@/utils/processes/definition/migration/moduleFiles";
import {
  CHANGE_NAME,
  GRID_PARAMETER_ID,
  LOAD_NAME,
  MODULE,
  NO_RULES,
  PARAMETER_ID,
  PROCESS_ID,
  reportProcess,
  reportValues,
} from "@/utils/processes/definition/migration/test-utils/migrationFixtures";

const OTHER_MODULE = "com.acme.other";
const FILE = "acme-report.js";

const migration = () => collectProcessMigration(reportProcess(), reportValues(), NO_RULES);
const source = (javaPackage: string, code: string) => ({ javaPackage, files: [{ path: FILE, code }] });
const NAMESPACES = "OB.ACME = OB.ACME || {};\nOB.ACME.Report = OB.ACME.Report || {};";

describe("checkEquivalence", () => {
  it("accepts the generated file", () => {
    expect(checkEquivalence([migration()], [source(MODULE, renderModuleFile([migration()]))])).toEqual([]);
  });

  it("reports a function whose code differs, a missing one and a missing module scope", () => {
    const code = `OB.ACME = {};\nOB.ACME.Report = { onLoad: () => "changed" };`;

    expect(checkEquivalence([migration()], [source(MODULE, code)])).toEqual([
      `Acme Report: onLoad ${LOAD_NAME} differs from its column code`,
      `Acme Report: onParameterChange ${CHANGE_NAME} has no function once the module files are loaded`,
      "Acme Report: its module scope is not in any module file",
    ]);
  });

  it("reports a hook lost because a later write replaced its namespace", () => {
    const code = `${renderModuleFile([migration()])}\nOB.ACME.Report = {};`;

    expect(checkEquivalence([migration()], [source(MODULE, code)])).toEqual([
      `Acme Report: onLoad ${LOAD_NAME} has no function once the module files are loaded`,
      `Acme Report: onParameterChange ${CHANGE_NAME} has no function once the module files are loaded`,
    ]);
  });

  it("keeps the hooks of a module scope that replaces their namespace, since the scope runs first", () => {
    const scope = "const helper = (view) => view.id;\nOB.ACME.Report = { own: helper };\nreturn { helper };";
    const replacing = collectProcessMigration(
      reportProcess(),
      reportValues({ [valueKey("EM_ETMETA_PAYSCRIPT_LOGIC", PROCESS_ID)]: scope }),
      NO_RULES
    );

    expect(checkEquivalence([replacing], [source(MODULE, renderModuleFile([replacing]))])).toEqual([]);
  });

  it("only requires a function for processes that share names implemented elsewhere", () => {
    const sharing = collectProcessMigration(
      { ...reportProcess(), name: "Sharing" },
      reportValues({ [valueKey("EM_ETMETA_ONLOAD", PROCESS_ID)]: "() => 'own copy'" }),
      NO_RULES
    );

    expect(checkEquivalence([migration()], [source(MODULE, renderModuleFile([migration()]))], [sharing])).toEqual([]);
  });

  it("reports files that fail and names defined by more than one module", () => {
    const issues = checkEquivalence(
      [],
      [
        source(MODULE, `${NAMESPACES}\n${LOAD_NAME} = () => 1;`),
        source(OTHER_MODULE, `${NAMESPACES}\n${LOAD_NAME} = () => 2;`),
        { javaPackage: OTHER_MODULE, files: [{ path: "broken.js", code: "const = ;" }] },
      ]
    );

    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatch(new RegExp(`^file failed: ${OTHER_MODULE}/broken.js: `));
    expect(issues[1]).toBe(`defined by more than one module: ${LOAD_NAME}: ${MODULE}, ${OTHER_MODULE}`);
  });
});

describe("checkEquivalence with a dispatcher", () => {
  it("accepts each parameter code held under its identifier, and runs the code of the parameter that changed", () => {
    const process = {
      ...reportProcess(),
      parameters: [
        { id: PARAMETER_ID, name: "Deposit", onChangeFunction: CHANGE_NAME },
        { id: GRID_PARAMETER_ID, name: "Withdrawal", onChangeFunction: CHANGE_NAME },
      ],
    };
    const values = reportValues({
      [valueKey("EM_ETMETA_ON_PARAMETER_CHANGE", GRID_PARAMETER_ID)]: "() => 'withdrawal'",
    });
    const migration = collectProcessMigration(process, values, NO_RULES);
    const code = renderModuleFile(dedupeSharedNames([migration]));

    expect(checkEquivalence([migration], [source(MODULE, code)])).toEqual([]);
    const { definitions } = loadModuleSources([source(MODULE, code)]);
    const dispatch = definitions.get(CHANGE_NAME)?.[0].value as (item: { paramId: string }) => unknown;
    expect(dispatch({ paramId: GRID_PARAMETER_ID })).toBe("withdrawal");
    expect(dispatch({ paramId: "unknown" })).toBeUndefined();
  });
});

describe("loadModuleSources", () => {
  it("runs top-level code that touches the platform and records object literals", () => {
    const code = [
      "OB.Utilities.Action.set('popup', async () => {});",
      "const amount = new BigDecimal('1');",
      "OB.ACME = OB.ACME || {};",
      "OB.ACME.Report = { onLoad: function () { return amount; } };",
    ].join("\n");

    const { definitions, failures } = loadModuleSources([source(MODULE, code)]);

    expect(failures).toEqual([]);
    expect(typeof definitions.get(LOAD_NAME)?.[0].value).toBe("function");
    expect(findDuplicateNames(definitions)).toEqual([]);
  });

  it("registers the code wrapped with the New UI signature marker, in every module that uses it", () => {
    const marked = (name: string, code: string) =>
      `OB.NewUI = OB.NewUI || {};\nOB.ACME = OB.ACME || {};\nOB.ACME.${name} = OB.NewUI.newUiSignature(${code});`;

    const { definitions, failures, ob } = loadModuleSources([
      source(MODULE, marked("first", "() => 'first'")),
      source(OTHER_MODULE, marked("second", "() => 'second'")),
    ]);

    expect(failures).toEqual([]);
    expect(String((ob.ACME as Record<string, unknown>).first)).toBe("() => 'first'");
    expect(String((ob.ACME as Record<string, unknown>).second)).toBe("() => 'second'");
    expect(findDuplicateNames(definitions)).toEqual([]);
  });
});

describe("normalizeCode", () => {
  it("ignores indentation, trailing spaces and blank lines", () => {
    expect(normalizeCode("  a();  \n\n\tb();")).toBe("a();\nb();");
  });
});
