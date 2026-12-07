import type { ListOption } from "@workspaceui/api-client/src/api/types";
import type { FieldController, FooterButtonHandle, FormHandle, GridController, ViewController } from "../scriptProxies";

/** Test doubles of the script proxies' controllers, shared by their unit tests. */

/** Minimal react-hook-form stub: an in-memory value map with jest spies. */
export const makeFormHandle = (initial: Record<string, unknown> = {}) => {
  const values = { ...initial };
  const setValue = jest.fn((name: string, value: unknown) => {
    values[name] = value;
  });
  const handle: FormHandle = {
    getValues: (name?: string) => (name === undefined ? values : values[name]),
    setValue,
  };
  return { handle, values, setValue };
};

/** FieldController of jest spies, with an in-memory value-map store for getValueMap. */
export const makeController = (valueMaps: Record<string, ListOption[]> = {}): FieldController => ({
  setRequired: jest.fn(),
  setDisabled: jest.fn(),
  setDisplayed: jest.fn(),
  isDisplayed: jest.fn(() => true),
  setTitle: jest.fn(),
  setValueMap: jest.fn(),
  getValueMap: jest.fn((name: string) => valueMaps[name] ?? []),
  addField: jest.fn(),
  removeField: jest.fn(),
  focusField: jest.fn(),
});

/** ViewController of jest spies, with a configurable footer-button list. */
export const makeViewController = (footerButtons: FooterButtonHandle[] = []): ViewController => ({
  refresh: jest.fn(),
  fireOnPause: jest.fn(),
  handleReadOnlyLogic: jest.fn(),
  handleButtonsStatus: jest.fn(),
  getSelection: jest.fn(() => []),
  selectAllRecords: jest.fn(),
  getFooterButtons: jest.fn(() => footerButtons),
  setCancelHidden: jest.fn(),
  setCloseHidden: jest.fn(),
  isOkButtonEnabled: jest.fn(() => false),
  enableOkButton: jest.fn(),
  openProcess: jest.fn(),
});

/** GridController of jest spies, overridable per test for the read accessors. */
export const makeGridController = (overrides: Partial<GridController> = {}): GridController => ({
  getSelectedRecords: jest.fn(() => []),
  selectRecord: jest.fn(),
  deselectRecord: jest.fn(),
  selectSingleRecord: jest.fn(),
  deselectAllRecords: jest.fn(),
  userSelectAllRecords: jest.fn(),
  getRows: jest.fn(() => []),
  getRecord: jest.fn(),
  getRecordIndex: jest.fn(() => -1),
  getEditedRecord: jest.fn(),
  getTotalRows: jest.fn(() => 0),
  setEditValue: jest.fn(),
  getEditValues: jest.fn(() => ({})),
  getEditedCell: jest.fn(),
  invalidateCache: jest.fn(),
  fetchData: jest.fn(),
  getCriteria: jest.fn(),
  addSelectedIDsToCriteria: jest.fn(),
  getFieldByColumnName: jest.fn(),
  setRowActions: jest.fn(),
  onDataArrived: jest.fn(),
  onSelectionChanged: jest.fn(),
  onRecordChange: jest.fn(),
  onSelectionToggle: jest.fn(),
  setColumnOnChange: jest.fn(),
  setColumnValidator: jest.fn(),
  ...overrides,
});

/** Casts a proxy method (typed `unknown` through the index signature) to a callable. */
export const call = (fn: unknown) => fn as (...args: unknown[]) => unknown;
