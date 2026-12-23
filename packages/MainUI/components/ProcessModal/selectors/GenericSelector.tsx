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

import { getFieldReference } from "@/utils";
import { type Field, FieldType, type ProcessParameter } from "@workspaceui/api-client/src/api/types";
import { useFormContext } from "react-hook-form";
import { TextInput } from "@/components/Form/FormView/selectors/components/TextInput";
import RadioSelector from "./RadioSelector";

interface GenericSelectorProps {
  parameter: ProcessParameter;
  readOnly?: boolean;
  /** The parameter as a form field (`ProcessParameterMapper`); built from the parameter when not given. */
  field?: Field;
}

/** The form field the text input needs (its accessible name and required mark), from the parameter itself. */
const toTextField = (parameter: ProcessParameter): Field =>
  ({
    name: parameter.name,
    isMandatory: Boolean(parameter.mandatory),
  }) as Field;

/**
 * Text parameter, and fallback of any reference without a selector of its own. It is drawn with the text input of
 * the form, so it looks exactly like a form field in its normal, focused and disabled states; its value, validation
 * and registration are the ones it always had.
 */
const GenericSelector = ({ parameter, readOnly, field }: GenericSelectorProps) => {
  const { register, watch, setValue } = useFormContext();
  const reference = getFieldReference(parameter.reference);

  if (reference === FieldType.LIST) {
    return <RadioSelector parameter={parameter} data-testid="RadioSelector__6d8277" />;
  }

  // Don't render if parameter doesn't have a name
  if (!parameter.name) {
    return null;
  }

  const identifierValue = watch(`${parameter.name}$_identifier`);
  const fieldValue = watch(parameter.name);

  return (
    <TextInput
      field={field ?? toTextField(parameter)}
      readOnly={readOnly}
      value={identifierValue || fieldValue || ""}
      setValue={(value: string) => setValue(parameter.name, value, { shouldDirty: true, shouldValidate: true })}
      {...register(parameter.name, {
        required: parameter.required,
        disabled: readOnly,
      })}
      data-testid={`TextInput__${parameter.name}`}
    />
  );
};

export default GenericSelector;
