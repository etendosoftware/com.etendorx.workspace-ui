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

import { useEffect, useRef } from "react";
import { useFormContext } from "react-hook-form";
import type { Field } from "@workspaceui/api-client/src/api/types";
import Select from "@/components/Form/FormView/selectors/components/Select/Select";
import { useTableDirDatasource } from "@/hooks/datasource/useTableDirDatasource";
import { useProcessDefaultsReady } from "@/components/ProcessModal/ProcessDefaultsReadyContext";
import { useDefaultFirstOption } from "@/hooks/useDefaultFirstOption";
import { useSelectFieldOptions } from "@/hooks/useSelectFieldOptions";
import type { ProcessSelectorContext } from "@/hooks/types";
import { getPickListColumns } from "@/utils/form/pickListColumns";

export const TableDirSelector = ({
  field,
  isReadOnly,
  isProcessModal,
  staticOptions,
  selectedRecordsCount,
  processContext,
}: {
  field: Field;
  isReadOnly: boolean;
  isProcessModal?: boolean;
  staticOptions?: Array<{ id: string; name: string }>;
  selectedRecordsCount?: number;
  processContext?: ProcessSelectorContext;
}) => {
  const { records, loading, refetch, loadMore, hasMore, search, minSearchChars } = useTableDirDatasource({
    field,
    isProcessModal,
    staticOptions,
    selectedRecordsCount,
    processContext,
  });
  const options = useSelectFieldOptions(field, records);
  const columns = getPickListColumns(field.selector?.pickListColumns);

  // A mandatory parameter of a process that starts empty asks for its options when the modal opens, not when it is
  // focused: Classic loads them at once, so a parameter with a single option (the action of Add Payment) starts on it
  const { getValues } = useFormContext();
  const defaultsReady = useProcessDefaultsReady();
  const optionsRequested = useRef(false);
  const fieldName = field.hqlName || field.columnName || field.name;
  useEffect(() => {
    if (!isProcessModal || !defaultsReady || !field.isMandatory || optionsRequested.current) return;
    if (loading || options.length > 0 || staticOptions !== undefined) return;
    const value = getValues(fieldName);
    if (value !== undefined && value !== null && value !== "") return;
    optionsRequested.current = true;
    refetch();
  }, [
    isProcessModal,
    defaultsReady,
    field.isMandatory,
    loading,
    options.length,
    staticOptions,
    getValues,
    fieldName,
    refetch,
  ]);

  useDefaultFirstOption({ field, options, loading, enabled: Boolean(isProcessModal), selectWhenEmpty: false });

  return (
    <Select
      name={field.hqlName || field.columnName || field.name}
      options={options}
      onFocus={refetch}
      onSearch={search}
      isReadOnly={isReadOnly}
      field={field}
      columns={columns}
      onLoadMore={loadMore}
      loading={loading}
      hasMore={hasMore}
      minSearchChars={minSearchChars}
      data-testid="Select__2e8a5b"
    />
  );
};
