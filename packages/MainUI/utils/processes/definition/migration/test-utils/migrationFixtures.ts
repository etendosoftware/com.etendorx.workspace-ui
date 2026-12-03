import { valueKey } from "@/utils/processes/definition/migration/configScript";
import type { DictionaryProcess, MigrationRules } from "@/utils/processes/definition/migration/moduleFiles";

export const PROCESS_ID = "71E00A0E964E43AE81C5AFBCDCA5F87C";
export const PARAMETER_ID = "4EDC18E376BB4EEB937AE1F1EF4EB8B1";
export const GRID_PARAMETER_ID = "0AC32C93E78E47FBA10B62CB1AE72303";
export const MODULE = "com.acme.reports";
export const LOAD_NAME = "OB.ACME.Report.onLoad";
export const CHANGE_NAME = "OB.ACME.Report.organizationOnChange";
export const LOAD_CODE = "async (process, view) => {\n  return helper(view);\n}";
export const CHANGE_CODE = "(item, view, form) => {\n  form.setValue(`multi\n  line`);\n}";
export const GRID_CODE = "(grid) => grid.refresh()";
export const MODULE_SCOPE = "const helper = (view) => view.id;\nreturn { helper };";

export const NO_RULES: MigrationRules = { registryHooks: [], removedHooks: [], addedHooks: [] };

/** A process with an onLoad and a parameter change bound by Classic name, and a grid hook without name. */
export const reportProcess = (): DictionaryProcess => ({
  id: PROCESS_ID,
  name: "Acme Report",
  module: MODULE,
  loadFunction: LOAD_NAME,
  parameters: [
    { id: PARAMETER_ID, name: "Organization", onChangeFunction: CHANGE_NAME },
    { id: GRID_PARAMETER_ID, name: "Lines" },
  ],
});

/** The column values of {@link reportProcess}. */
export const reportValues = (overrides: Record<string, string> = {}): Map<string, string> =>
  new Map(
    Object.entries({
      [valueKey("EM_ETMETA_ONLOAD", PROCESS_ID)]: LOAD_CODE,
      [valueKey("EM_ETMETA_ON_PARAMETER_CHANGE", PARAMETER_ID)]: CHANGE_CODE,
      [valueKey("EM_ETMETA_PAYSCRIPT_LOGIC", PROCESS_ID)]: MODULE_SCOPE,
      ...overrides,
    })
  );
