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

import type { EntityData, EntityValue, Field, Tab } from "@workspaceui/api-client/src/api/types";
import type {
  TranslationKeys,
  Translations,
  TranslateFunction as TranslateFunctionType,
} from "@workspaceui/componentlibrary/src/locales/types";

export type TranslateFunction = TranslateFunctionType;

export type { TranslationKeys, Translations };

export enum FieldName {
  INPUT_NAME = "inputName",
  HQL_NAME = "hqlName",
  COLUMN_NAME = "columnName",
}

/**
 * Stable snapshot of a Process Definition modal's form state plus its process
 * id. Threaded down from the modal to selector hooks so cascading dropdowns
 * (e.g. Payment Method → Financial Account inside "Etendo Payment Execution")
 * can build their datasource fetch with the same context that Classic emits:
 * raw process-parameter keys plus `_processDefinitionId`, `_selectorFieldId`,
 * `columnName`, `IsSelectorItem`, `_org`, `inpadOrgId`.
 */
export interface ProcessSelectorContext {
  processId: string;
  /** Values of the process parameters, by `dBColumnName`. */
  values: Record<string, EntityValue>;
  /**
   * The parameter values as they are when a request is built. `values` is the snapshot of the last render; a script
   * that asks for the options right after setting values (Classic `item.fetchData()` in `onLoad`) must send those.
   */
  getValues?: () => Record<string, EntityValue>;
  /**
   * Values of the record the process was opened from, by input name, and its id by the name of its key column.
   * Absent when there is no record.
   */
  recordValues?: Record<string, unknown>;
  /** Whether the process was opened with several records selected. */
  hasMultipleRecords?: boolean;
}

export interface UseTableDirDatasourceParams {
  field: Field;
  tab?: Tab;
  pageSize?: number;
  initialPageSize?: number;
  isProcessModal?: boolean;
  staticOptions?: Array<{ id: string; name: string; [key: string]: unknown }>;
  selectedRecordsCount?: number;
  processContext?: ProcessSelectorContext;
}

export interface ContextItem {
  id: string;
  label: string;
  contextString: string;
  recordId: string;
}

export interface RecordContextData {
  selectedRecords: EntityData[];
  hasSelectedRecords: boolean;
  contextString: string;
  contextItems: ContextItem[];
}
