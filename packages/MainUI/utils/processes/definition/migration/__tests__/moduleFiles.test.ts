import { valueKey } from "@/utils/processes/definition/migration/configScript";
import {
  collectProcessMigration,
  dedupeSharedNames,
  MODULE_SCOPE_KIND,
  moduleScopeBody,
  renderManifest,
  renderModuleFile,
  targetPath,
} from "@/utils/processes/definition/migration/moduleFiles";
import {
  CHANGE_CODE,
  CHANGE_NAME,
  GRID_CODE,
  GRID_PARAMETER_ID,
  LOAD_CODE,
  LOAD_NAME,
  MODULE_SCOPE,
  NO_RULES,
  PARAMETER_ID,
  PROCESS_ID,
  reportProcess,
  reportValues,
} from "@/utils/processes/definition/migration/test-utils/migrationFixtures";

const GRID_COLUMN = "EM_ETMETA_ON_GRID_LOAD";
const GRID_RULES = { ...NO_RULES, registryHooks: [{ recordId: GRID_PARAMETER_ID, kind: "onGridLoad" as const }] };

describe("collectProcessMigration", () => {
  it("places each hook with code under its Classic name and keeps the module scope", () => {
    const migration = collectProcessMigration(reportProcess(), reportValues(), NO_RULES);

    expect(migration.hooks.map(targetPath)).toEqual([LOAD_NAME, CHANGE_NAME]);
    expect(migration.hooks[1]).toMatchObject({ recordId: PARAMETER_ID, kind: "onParameterChange", code: CHANGE_CODE });
    expect(migration.moduleScope).toBe(MODULE_SCOPE);
    expect(migration.problems).toEqual([]);
  });

  it("registers a hook without Classic name by identifier only when a rule says so", () => {
    const values = reportValues({ [valueKey(GRID_COLUMN, GRID_PARAMETER_ID)]: GRID_CODE });

    expect(collectProcessMigration(reportProcess(), values, NO_RULES).problems).toEqual([
      `onGridLoad of ${GRID_PARAMETER_ID} has code but no Classic name nor registry rule`,
    ]);
    const migration = collectProcessMigration(reportProcess(), values, GRID_RULES);
    expect(migration.hooks.map(targetPath)).toContain(`OB.NewUI.parameters.${GRID_PARAMETER_ID}.onGridLoad`);
    expect(migration.problems).toEqual([]);
  });

  it("drops removed hooks and adds hooks never published in the columns", () => {
    const rules = {
      ...NO_RULES,
      removedHooks: [{ recordId: PROCESS_ID, kind: "onLoad" as const }],
      addedHooks: [{ recordId: PARAMETER_ID, kind: "onParameterChange" as const, code: `  ${GRID_CODE}\n` }],
    };

    const migration = collectProcessMigration(reportProcess(), reportValues(), rules);

    expect(migration.hooks).toEqual([
      { recordId: PARAMETER_ID, kind: "onParameterChange", target: { classicName: CHANGE_NAME }, code: GRID_CODE },
    ]);
  });

  it("applies a documented patch, and fails when the patch no longer matches the code", () => {
    const patch = { recordId: PROCESS_ID, kind: "onLoad" as const, replace: "helper(view)", reason: "parity" };

    const migration = collectProcessMigration(reportProcess(), reportValues(), {
      ...NO_RULES,
      patchedHooks: [{ ...patch, with: "helper(view, 1)" }],
    });

    expect(migration.hooks[0].code).toBe(LOAD_CODE.replace("helper(view)", "helper(view, 1)"));
    expect(() =>
      collectProcessMigration(reportProcess(), reportValues(), {
        ...NO_RULES,
        patchedHooks: [{ ...patch, replace: "missing", with: "x" }],
      })
    ).toThrow(`patch of onLoad ${PROCESS_ID} does not match its code: missing`);
  });

  it("applies several patches of the same hook in order", () => {
    const patch = (replace: string, withText: string) => ({
      recordId: PROCESS_ID,
      kind: "onLoad" as const,
      replace,
      with: withText,
      reason: "parity",
    });

    const migration = collectProcessMigration(reportProcess(), reportValues(), {
      ...NO_RULES,
      patchedHooks: [patch("helper(view)", "helper(view, 1)"), patch("helper(view, 1)", "helper(view, 2)")],
    });

    expect(migration.hooks[0].code).toBe(LOAD_CODE.replace("helper(view)", "helper(view, 2)"));
  });

  it("patches the module scope of a process", () => {
    const migration = collectProcessMigration(reportProcess(), reportValues(), {
      ...NO_RULES,
      patchedHooks: [
        {
          recordId: PROCESS_ID,
          kind: MODULE_SCOPE_KIND,
          replace: "return {",
          with: "OB.ACME.helper = helper;\nreturn {",
          reason: "binds by name",
        },
      ],
    });

    expect(migration.moduleScope).toContain("OB.ACME.helper = helper;\nreturn {");
  });

  it("takes the module scope of a process from a rule when it has none in its column", () => {
    const scope = "OB.ACME.selectionChanged = (grid) => grid.refresh();\nreturn {};";
    const migration = collectProcessMigration(
      reportProcess(),
      reportValues({ [valueKey("EM_ETMETA_PAYSCRIPT_LOGIC", PROCESS_ID)]: "" }),
      { ...NO_RULES, addedHooks: [{ recordId: PROCESS_ID, kind: MODULE_SCOPE_KIND, code: scope }] }
    );

    expect(migration.moduleScope).toBe(scope);
  });

  it("does not take a PayScript DSL as module scope", () => {
    const values = reportValues({ [valueKey("EM_ETMETA_PAYSCRIPT_LOGIC", PROCESS_ID)]: "{ rules: [] }" });

    const migration = collectProcessMigration(reportProcess(), values, NO_RULES);

    expect(migration.moduleScope).toBeUndefined();
    expect(migration.problems).toEqual([
      `EM_ETMETA_PAYSCRIPT_LOGIC of ${PROCESS_ID} is a PayScript DSL, not a module scope`,
    ]);
  });
});

describe("dedupeSharedNames", () => {
  const withLoad = (name: string, code = LOAD_CODE) =>
    collectProcessMigration(
      { ...reportProcess(), name },
      reportValues({ [valueKey("EM_ETMETA_ONLOAD", PROCESS_ID)]: code }),
      NO_RULES
    );

  it("keeps the first definition of a name and reports a later one with different code", () => {
    const [kept, same, different] = dedupeSharedNames([
      withLoad("First"),
      withLoad("Same"),
      withLoad("Other", "() => 1"),
    ]);

    expect(kept.hooks).toHaveLength(2);
    expect(same.hooks).toEqual([]);
    expect(different.hooks).toEqual([]);
    expect(kept.problems).toEqual([`${LOAD_NAME} has different code in several hooks; only the first one is kept`]);
  });

  it("dispatches by parameter when parameters of one process bind a name with different code", () => {
    const process = {
      ...reportProcess(),
      parameters: [
        { id: PARAMETER_ID, name: "Deposit", onChangeFunction: CHANGE_NAME },
        { id: GRID_PARAMETER_ID, name: "Withdrawal", onChangeFunction: CHANGE_NAME },
      ],
    };
    const values = reportValues({ [valueKey("EM_ETMETA_ON_PARAMETER_CHANGE", GRID_PARAMETER_ID)]: GRID_CODE });

    const [migration] = dedupeSharedNames([collectProcessMigration(process, values, NO_RULES)]);
    const change = migration.hooks.find((hook) => hook.kind === "onParameterChange");

    expect(migration.problems).toEqual([]);
    expect(change?.variants).toEqual([
      { recordId: PARAMETER_ID, code: CHANGE_CODE },
      { recordId: GRID_PARAMETER_ID, code: GRID_CODE },
    ]);
    const file = renderModuleFile([migration]);
    expect(file).toContain(`${JSON.stringify(PARAMETER_ID)}: ${CHANGE_CODE},`);
    expect(file).toContain("return byParameter[item.paramId]?.(item, view, form, grid);");
  });
});

describe("renderModuleFile", () => {
  it("declares the namespaces and keeps the code and the module scope verbatim in one function", () => {
    const values = reportValues({ [valueKey(GRID_COLUMN, GRID_PARAMETER_ID)]: `${GRID_CODE};` });
    const migration = collectProcessMigration(reportProcess(), values, GRID_RULES);

    const file = renderModuleFile([migration], "../js/acme-report.js");

    expect(file).toContain(" * Classic counterpart: ../js/acme-report.js");
    expect(file).toContain(
      [
        "OB.ACME = OB.ACME || {};",
        "OB.ACME.Report = OB.ACME.Report || {};",
        "OB.NewUI = OB.NewUI || {};",
        "OB.NewUI.parameters = OB.NewUI.parameters || {};",
        `OB.NewUI.parameters["${GRID_PARAMETER_ID}"] = OB.NewUI.parameters["${GRID_PARAMETER_ID}"] || {};`,
      ].join("\n")
    );
    expect(file).toContain(
      [
        `// Acme Report (${PROCESS_ID})`,
        "(() => {",
        moduleScopeBody(MODULE_SCOPE),
        `${LOAD_NAME} = OB.NewUI.newUiSignature(${LOAD_CODE});`,
        `${CHANGE_NAME} = OB.NewUI.newUiSignature(${CHANGE_CODE});`,
        `OB.NewUI.parameters["${GRID_PARAMETER_ID}"].onGridLoad = ${GRID_CODE};`,
        "})();",
      ].join("\n")
    );
  });

  it("assigns the hooks directly when the process has no module scope, and skips processes without hooks", () => {
    const withoutScope = collectProcessMigration(
      reportProcess(),
      reportValues({ [valueKey("EM_ETMETA_PAYSCRIPT_LOGIC", PROCESS_ID)]: "" }),
      NO_RULES
    );
    const empty = collectProcessMigration({ ...reportProcess(), name: "Empty" }, new Map(), NO_RULES);

    const file = renderModuleFile([withoutScope, empty]);

    expect(file).toContain(`// Acme Report (${PROCESS_ID})\n${LOAD_NAME} = OB.NewUI.newUiSignature(${LOAD_CODE});`);
    expect(file).not.toContain("(() => {");
    expect(file).not.toContain("// Empty");
    expect(file).not.toContain("Classic counterpart");
  });
});

describe("renderModuleFile, other cases", () => {
  it("keeps a process with only its module scope, which may register functions by name", () => {
    const scopeOnly = collectProcessMigration(
      { ...reportProcess(), loadFunction: null, parameters: [] },
      reportValues(),
      NO_RULES
    );

    expect(scopeOnly.hooks).toEqual([]);
    expect(renderModuleFile([scopeOnly])).toContain(["(() => {", moduleScopeBody(MODULE_SCOPE), "})();"].join("\n"));
  });

  it("wraps a dispatcher under its Classic name with the New UI signature marker", () => {
    const [migration] = dedupeSharedNames([
      {
        process: reportProcess(),
        problems: [],
        hooks: [
          { recordId: "P1", kind: "onParameterChange", target: { classicName: CHANGE_NAME }, code: "() => 1" },
          { recordId: "P2", kind: "onParameterChange", target: { classicName: CHANGE_NAME }, code: "() => 2" },
        ],
      },
    ]);

    expect(renderModuleFile([migration])).toContain(
      `${CHANGE_NAME} = OB.NewUI.newUiSignature((item, view, form, grid) => {`
    );
  });
});

describe("moduleScopeBody", () => {
  it("drops only the final top-level return, also when it spans several lines", () => {
    const scope = "const a = () => {\n  return 1;\n};\nreturn {\n  a,\n};";

    expect(moduleScopeBody(scope)).toBe("const a = () => {\n  return 1;\n};");
    expect(moduleScopeBody("const b = 2;")).toBe("const b = 2;");
  });
});

describe("renderManifest", () => {
  it("lists the files in load order with the current API version", () => {
    expect(JSON.parse(renderManifest(["a.js", "b.js"]))).toEqual({ apiVersion: 1, files: ["a.js", "b.js"] });
  });
});
