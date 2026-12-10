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
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { createContext, useContext, type ReactNode } from "react";
import type { Tab } from "@workspaceui/api-client/src/api/types";

interface WindowReferenceGridContextValue {
  // Use Refs for dynamic data to prevent context updates from triggering re-renders
  // biome-ignore lint/suspicious/noExplicitAny: generic data
  effectiveRecordValuesRef: React.MutableRefObject<any>;
  // biome-ignore lint/suspicious/noExplicitAny: generic data
  parametersRef: React.MutableRefObject<any>;
  // biome-ignore lint/suspicious/noExplicitAny: generic array of fields
  fieldsRef: React.MutableRefObject<any[]>;
  // biome-ignore lint/suspicious/noExplicitAny: handler function
  handleRecordChangeRef: React.MutableRefObject<((row: any, changes: any) => void) | null>;
  // biome-ignore lint/suspicious/noExplicitAny: validations array
  validationsRef: React.MutableRefObject<any[]>;
  // biome-ignore lint/suspicious/noExplicitAny: active validations to trigger updates
  validations: any[];
  // biome-ignore lint/suspicious/noExplicitAny: user session
  session: any;
  tabId: string | undefined;
  /**
   * The P&E grid's own tab metadata (e.g. the "GL Item" tab inside the Add
   * Payment process). Distinct from the ambient {@link useTabContext} value,
   * which carries the *outer* record's tab. Cells use this to scope selector
   * default-criteria and filter context to the right table.
   */
  tab?: Tab | null;
  fieldReadOnlyMap: Record<string, boolean>;
  shouldSendOrg: boolean;
  /**
   * Set of `columnName`s whose mandatory-validation failed for the active
   * create-row. Consumers use it to flip the cell visual to red.
   */
  createRowErrors: Set<string>;
  /** The cells a column validator rejected, by row id: their values are kept and the cells are marked. */
  validatorErrors: Map<string, Set<string>>;
  /** Drops a single column from {@link createRowErrors} (called on edit). */
  clearCellError: (columnName: string) => void;
  /**
   * Monotonic counter bumped whenever `applyFieldInteractions` produces a
   * non-empty sibling patch (e.g. mutually-exclusive column was zeroed). Flows
   * down to each `GridCellEditor` as a prop so its `memo` comparator detects
   * the change and re-renders — without this, the editor never re-evaluates
   * `row.original[col.columnName]` for the sibling cell in MRT create-rows
   * (which aren't in `localRecords` and so don't trigger re-render via state).
   */
  siblingPatchVersion: number;
  /** Called when the user leaves a cell: the grid validates its rows again, as Classic `validateRows`. */
  onCellEditEnd?: () => void;
}

const WindowReferenceGridContext = createContext<WindowReferenceGridContextValue | undefined>(undefined);

export const WindowReferenceGridProvider = ({
  children,
  value,
}: {
  children: ReactNode;
  value: WindowReferenceGridContextValue;
}) => {
  return <WindowReferenceGridContext.Provider value={value}>{children}</WindowReferenceGridContext.Provider>;
};

export const useWindowReferenceGridContext = () => {
  const context = useContext(WindowReferenceGridContext);
  if (!context) {
    throw new Error("useWindowReferenceGridContext must be used within WindowReferenceGridProvider");
  }
  return context;
};
