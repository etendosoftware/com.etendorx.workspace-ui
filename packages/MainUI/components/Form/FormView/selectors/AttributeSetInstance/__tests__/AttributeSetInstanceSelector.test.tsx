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

import { render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import type { Field } from "@workspaceui/api-client/src/api/types";
import AttributeSetInstanceSelector from "../AttributeSetInstanceSelector";
import { FULL_TEXT_ATTRIBUTE } from "@/utils/form/fullText";

jest.mock("../AttributeSetInstanceModal", () => ({ __esModule: true, default: () => null }));
jest.mock("@/hooks/useProductAttributeSet", () => ({
  useProductAttributeSet: () => ({ attributeSetId: null, loading: false }),
}));

const FIELD = { id: "asi", hqlName: "attributeSetValue", name: "Attribute Set Value" } as unknown as Field;
const LONG_VALUE = "L12345_#SN-2026-000123_Guarantee 31-12-2027";

const Harness = () => {
  const methods = useForm({
    defaultValues: { attributeSetValue: "A1", attributeSetValue$_identifier: LONG_VALUE },
  });
  return (
    <FormProvider {...methods}>
      <AttributeSetInstanceSelector field={FIELD} isReadOnly />
    </FormProvider>
  );
};

describe("AttributeSetInstanceSelector", () => {
  it("marks the chosen value, so the tooltip of the field can show it in full", () => {
    render(<Harness />);

    expect(screen.getByText(LONG_VALUE)).toHaveAttribute(FULL_TEXT_ATTRIBUTE, "");
  });
});
