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
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm, useFormContext } from "react-hook-form";
import { BaseSelector } from "@/components/Form/FormView/selectors/BaseSelector";
import { FormInitializationProvider } from "@/contexts/FormInitializationContext";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";
import { cutText } from "@/utils/testUtils/elementSize";
import { FormMode } from "@workspaceui/api-client/src/api/types";

const DATE = "dateOrdered";
const OLD_DATE = "2026-11-01";
const TYPED_DATE = "2026-11-30";
/** The date as the callout payload sends it, in the Classic format. */
const TYPED_DATE_IN_PAYLOAD = "30-11-2026";

const DATE_FIELD = {
  hqlName: DATE,
  columnName: "DateOrdered",
  inputName: "inpdateordered",
  name: DATE,
  column: { reference: FIELD_REFERENCE_CODES.DATE.id, callout: "SL_Order_UpdateLinesDate" },
  isMandatory: false,
  displayed: true,
  readOnlyLogicExpression: "",
};

const mockTab = {
  id: "TAB1",
  table: "TBL",
  window: "WIN",
  entityName: "Order",
  fields: {
    id: { hqlName: "id", columnName: "C_Order_ID", inputName: "inpcOrderId", name: "id", column: { reference: "10" } },
    [DATE]: DATE_FIELD,
  },
};

const mockCalloutCalls: Record<string, unknown>[] = [];
/** Whether the control commits a new value when it is left (false: the user left it untouched). */
let mockCommitsOnBlur = true;

jest.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
  usePathname: () => "/",
  useSearchParams: () => ({ get: jest.fn(), forEach: jest.fn() }),
}));
jest.mock("@/hooks/useDisplayLogic", () => ({ __esModule: true, default: () => true }));
jest.mock("@/hooks/useFormParent", () => ({ __esModule: true, default: () => ({}) }));
jest.mock("@/stores/userStore", () => ({
  useUserStore: (selector: (state: { session: Record<string, unknown> }) => unknown) => selector({ session: {} }),
}));
jest.mock("@/contexts/tab", () => ({
  useTabContext: () => ({ tab: mockTab, setAuxiliaryInputs: jest.fn() }),
}));
jest.mock("@/hooks/useCallout", () => ({
  useCallout: () => async (data: Record<string, unknown>) => {
    mockCalloutCalls.push(data);
    return { columnValues: {} };
  },
}));

/**
 * A control that, like the date input (autocomplete) or a math expression, commits its value to the form only
 * when it is left.
 */
jest.mock("@/components/Form/FormView/selectors/GenericSelector", () => ({
  GenericSelector: () => {
    const { setValue } = useFormContext();
    return (
      <input
        data-testid="blur-committed-input"
        onBlur={() => {
          if (mockCommitsOnBlur) setValue(DATE, TYPED_DATE, { shouldDirty: true });
        }}
      />
    );
  },
}));

const Wrapper = ({ children }: { children: React.ReactNode }) => {
  const methods = useForm({ defaultValues: { [DATE]: OLD_DATE } });
  return (
    <FormInitializationProvider value={{ isFormInitializing: false }}>
      <FormProvider {...methods}>{children}</FormProvider>
    </FormInitializationProvider>
  );
};

describe("BaseSelector callout of a value committed when the field is left", () => {
  /** Renders the field in the given form mode, leaves its control and waits for the callout manager. */
  const leaveField = async (formMode: FormMode) => {
    const { getByTestId } = render(
      <Wrapper>
        <BaseSelector field={DATE_FIELD as never} formMode={formMode} />
      </Wrapper>
    );
    await act(async () => {
      fireEvent.blur(getByTestId("blur-committed-input"));
    });
    // The callout manager resumes in a timeout once the values are applied
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  };

  beforeEach(() => {
    mockCalloutCalls.length = 0;
    mockCommitsOnBlur = true;
  });

  it.each([FormMode.EDIT, FormMode.NEW])(
    "runs the callout with the value the control commits on its blur (%s)",
    async (formMode) => {
      await leaveField(formMode);

      expect(mockCalloutCalls).toHaveLength(1);
      expect(mockCalloutCalls[0].inpdateordered).toBe(TYPED_DATE_IN_PAYLOAD);
    }
  );

  it("does not run the callout of a new record's field the user left untouched", async () => {
    mockCommitsOnBlur = false;

    await leaveField(FormMode.NEW);

    expect(mockCalloutCalls).toHaveLength(0);
  });
});

describe("BaseSelector long names (ETC-97)", () => {
  const HELP = "Date of the order";
  const SHOW_DELAY = 600;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    ["shows the full name with the help when the name is cut", true, `${DATE}\n\n${HELP}`],
    ["keeps only the native help when the name fits", false, undefined],
  ])("%s", (_case, isCut, expectedText) => {
    render(
      <Wrapper>
        <BaseSelector field={{ ...DATE_FIELD, helpComment: HELP } as never} formMode={FormMode.EDIT} />
      </Wrapper>
    );
    const name = screen.getByText(DATE);
    if (isCut) cutText(name);

    fireEvent.mouseEnter(name);
    act(() => {
      jest.advanceTimersByTime(SHOW_DELAY);
    });

    expect(screen.getByTitle(HELP)).toContainElement(name);
    expect(screen.queryByRole("tooltip")?.textContent).toBe(expectedText);
  });
});
