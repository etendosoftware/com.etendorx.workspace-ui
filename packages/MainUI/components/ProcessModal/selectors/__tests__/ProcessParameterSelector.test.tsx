import { FULL_TEXT_ATTRIBUTE } from "@/utils/form/fullText";
import { cutText } from "@/utils/testUtils/elementSize";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { ProcessParameterSelector } from "../ProcessParameterSelector";
import { REQUIRED_MARK_LABEL } from "@/components/Form/FormView/selectors/components/FieldLabelRow";

// Mock Next.js server dependencies
jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
  revalidateTag: jest.fn(),
}));

jest.mock("@/app/actions/revalidate", () => ({
  revalidateDopoProcess: jest.fn(),
}));

// Mock hooks and components
jest.mock("@/stores/userStore", () => ({
  useUserStore: (selector: any) => selector({ session: {} }),
}));

jest.mock("@/components/Form/FormView/selectors/PasswordSelector", () => ({
  PasswordSelector: ({ field }: any) => <input data-testid="password-selector" name={field.hqlName} type="password" />,
}));

jest.mock("@/components/Form/FormView/selectors/BooleanSelector", () => ({
  BooleanSelector: ({ field }: any) => <input data-testid="boolean-selector" name={field.hqlName} type="checkbox" />,
}));

jest.mock("@/components/Form/FormView/selectors/NumericSelector", () => ({
  NumericSelector: ({ field, dirtyOnEdit }: any) => (
    <input data-testid="numeric-selector" name={field.hqlName} type="number" data-dirty-on-edit={String(dirtyOnEdit)} />
  ),
}));

jest.mock("@/components/Form/FormView/selectors/DateSelector", () => ({
  DateSelector: ({ field }: any) => <input data-testid="date-selector" name={field.hqlName} type="date" />,
}));

jest.mock("@/components/Form/FormView/selectors/DatetimeSelector", () => {
  return function DatetimeSelector({ field }: { field: { hqlName: string } }) {
    return <input data-testid="datetime-selector" name={field.hqlName} type="datetime-local" />;
  };
});

jest.mock("@/components/Form/FormView/selectors/SelectSelector", () => ({
  SelectSelector: ({ field }: any) => <select data-testid="select-selector" name={field.hqlName} />,
}));

jest.mock("@/components/Form/FormView/selectors/TableDirSelector", () => ({
  TableDirSelector: ({ field }: any) => <select data-testid="tabledir-selector" name={field.hqlName} />,
}));

jest.mock("@/components/Form/FormView/selectors/QuantitySelector", () => {
  return function QuantitySelector({ field, isReadOnly }: { field: { hqlName: string }; isReadOnly?: boolean }) {
    return (
      <input data-testid="quantity-selector" name={field.hqlName} type="number" step="any" readOnly={isReadOnly} />
    );
  };
});

jest.mock("@/components/Form/FormView/selectors/ListSelector", () => ({
  ListSelector: ({ field }: any) => <select data-testid="list-selector" name={field.hqlName} />,
}));

jest.mock("@/components/Form/FormView/selectors/ImageSelector", () => ({
  ImageSelector: ({ field }: any) => <div data-testid="image-selector" title={field.hqlName} />,
}));

jest.mock("../GenericSelector", () => {
  return function GenericSelector({ parameter, field, readOnly }: any) {
    return (
      <input data-testid="generic-selector" name={parameter.name} data-field={field?.hqlName} readOnly={readOnly} />
    );
  };
});

// The legacy search affix is exercised in its own test; here we only assert that
// ProcessParameterSelector wraps the selector with it when a legacySearchUrl exists.
jest.mock("../LegacySelectorAffix", () => ({
  __esModule: true,
  default: ({ legacySearchUrl, children }: any) => (
    <div data-testid="legacy-affix" data-url={legacySearchUrl}>
      {children}
    </div>
  ),
}));

// The search / add buttons are exercised in their own test; here we only assert what
// ProcessParameterSelector hands them.
const mockSeenProcessContexts: any[] = [];
jest.mock("../ProcessSelectorActions", () => ({
  __esModule: true,
  default: ({ currentTab, processContext, onOpenProcess, children }: any) => {
    mockSeenProcessContexts.push(processContext);
    return (
      <div
        data-testid="selector-actions"
        data-tab={currentTab?.id ?? ""}
        data-process={processContext?.processId ?? ""}
        data-record={JSON.stringify(processContext?.recordValues ?? {})}
        data-multiple={String(Boolean(processContext?.hasMultipleRecords))}
        data-can-open={String(Boolean(onOpenProcess))}>
        {children}
      </div>
    );
  },
}));

jest.mock("../UploadFileSelector", () => ({
  UploadFileSelector: ({ field, onFileChange }: any) => (
    <div>
      <input data-testid="upload-file-selector" name={field.hqlName} readOnly />
      <button
        type="button"
        data-testid="upload-file-selector-trigger"
        onClick={() => onFileChange?.(field.columnName, null)}
      />
    </div>
  ),
}));

jest.mock("@/components/Label", () => ({
  __esModule: true,
  default: ({ name, htmlFor }: any) => (
    <label data-testid="parameter-label" htmlFor={htmlFor}>
      {name}
    </label>
  ),
}));

// Test wrapper component with form context
const TestWrapper = ({ children }: { children: React.ReactNode }) => {
  const form = useForm();
  return <FormProvider {...form}>{children}</FormProvider>;
};

describe("ProcessParameterSelector", () => {
  const baseParameter = {
    id: "test-id",
    name: "Test Parameter",
    dBColumnName: "test_column",
    reference: "String",
    mandatory: false,
    defaultValue: "",
    refList: [],
  } as any;

  it("should render parameter label correctly", () => {
    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={baseParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("parameter-label")).toHaveTextContent("Test Parameter");
  });

  it("captions a parameter renamed to be unique with its shared name", () => {
    render(
      <TestWrapper>
        <ProcessParameterSelector
          parameter={{ ...baseParameter, name: "expectedDifference", label: "There is a difference of" }}
        />
      </TestWrapper>
    );

    expect(screen.getByTestId("parameter-label")).toHaveTextContent("There is a difference of");
  });

  it("should show mandatory indicator when parameter is mandatory", () => {
    const mandatoryParameter = { ...baseParameter, mandatory: true };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={mandatoryParameter} />
      </TestWrapper>
    );

    expect(screen.getByLabelText(REQUIRED_MARK_LABEL)).toBeInTheDocument();
  });

  it("gives the label the same share of the row as the form fields", () => {
    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={baseParameter} />
      </TestWrapper>
    );

    const labelColumn = screen.getByTestId("parameter-label").parentElement as HTMLElement;
    expect(labelColumn).toHaveClass("w-[45%]");
    expect(labelColumn.nextElementSibling).toHaveClass("w-[55%]");
  });

  it("should render PasswordSelector for password reference", () => {
    const passwordParameter = { ...baseParameter, reference: "Password" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={passwordParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("password-selector")).toBeInTheDocument();
    expect(screen.getByTestId("password-selector")).toHaveAttribute("type", "password");
  });

  it("should render BooleanSelector for boolean reference", () => {
    const booleanParameter = { ...baseParameter, reference: "Yes/No" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={booleanParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("boolean-selector")).toBeInTheDocument();
    expect(screen.getByTestId("boolean-selector")).toHaveAttribute("type", "checkbox");
  });

  it("should render NumericSelector for numeric references", () => {
    const numericParameter = { ...baseParameter, reference: "Amount" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={numericParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("numeric-selector")).toBeInTheDocument();
    expect(screen.getByTestId("numeric-selector")).toHaveAttribute("type", "number");
  });

  it("keeps what the user types in a numeric parameter across a later re-application of the defaults", () => {
    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={{ ...baseParameter, reference: "Amount" }} />
      </TestWrapper>
    );

    expect(screen.getByTestId("numeric-selector")).toHaveAttribute("data-dirty-on-edit", "true");
  });

  it("should render GenericSelector for unsupported references", () => {
    const textParameter = { ...baseParameter, reference: "String" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={textParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("generic-selector")).toBeInTheDocument();
  });

  it("passes the parameter as a form field to GenericSelector, so it draws the text input of the form", () => {
    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={{ ...baseParameter, reference: "String" }} />
      </TestWrapper>
    );

    expect(screen.getByTestId("generic-selector")).toHaveAttribute("data-field", baseParameter.name);
  });

  it("shows a read-only quantity parameter as read-only", () => {
    render(
      <TestWrapper>
        <ProcessParameterSelector
          parameter={{ ...baseParameter, reference: "Quantity" }}
          logicFields={{ [`${baseParameter.name}.readonly`]: true }}
        />
      </TestWrapper>
    );

    expect(screen.getByTestId("quantity-selector")).toHaveAttribute("readonly");
  });

  it("should render GenericSelector as fallback for unknown references", () => {
    const unknownParameter = { ...baseParameter, reference: "UnknownType" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={unknownParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("generic-selector")).toBeInTheDocument();
  });

  it("should handle parameters without reference type", () => {
    const { reference, ...parameterWithoutReference } = baseParameter;

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={parameterWithoutReference} />
      </TestWrapper>
    );

    expect(screen.getByTestId("generic-selector")).toBeInTheDocument();
  });
  it("should render with description as title attribute", () => {
    const parameterWithDescription = {
      ...baseParameter,
      description: "This is a test parameter description",
    };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={parameterWithDescription} />
      </TestWrapper>
    );

    const container = screen.getByTitle("This is a test parameter description");
    expect(container).toBeInTheDocument();
  });

  it("shows the full value of a cut field with its description, as in the form", () => {
    jest.useFakeTimers();
    const description = "Document type of the report";
    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={{ ...baseParameter, description }} />
      </TestWrapper>
    );
    const label = screen.getByTestId("parameter-label");
    label.setAttribute(FULL_TEXT_ATTRIBUTE, "");
    cutText(label);

    fireEvent.mouseEnter(label);
    act(() => {
      jest.advanceTimersByTime(600);
    });

    expect(screen.getByRole("tooltip").textContent).toBe(`${baseParameter.name}\n\n${description}`);
    jest.useRealTimers();
  });

  it("should handle integer reference as numeric type", () => {
    const integerParameter = { ...baseParameter, reference: "Integer" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={integerParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("numeric-selector")).toBeInTheDocument();
  });

  it("should handle different boolean reference formats", () => {
    const booleanFormats = ["Yes/No", "YesNo", "Boolean"];

    booleanFormats.forEach((format, index) => {
      const { unmount } = render(
        <TestWrapper>
          <ProcessParameterSelector parameter={{ ...baseParameter, reference: format, id: `test-${index}` }} />
        </TestWrapper>
      );

      expect(screen.getByTestId("boolean-selector")).toBeInTheDocument();
      unmount();
    });
  });

  it("should render DateSelector for date reference", () => {
    const dateParameter = { ...baseParameter, reference: "Date" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={dateParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("date-selector")).toBeInTheDocument();
    expect(screen.getByTestId("date-selector")).toHaveAttribute("type", "date");
  });

  it("should render DatetimeSelector for datetime reference", () => {
    const datetimeParameter = { ...baseParameter, reference: "DateTime" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={datetimeParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("datetime-selector")).toBeInTheDocument();
    expect(screen.getByTestId("datetime-selector")).toHaveAttribute("type", "datetime-local");
  });

  it("should render SelectSelector for select reference", () => {
    const selectParameter = { ...baseParameter, reference: "Select" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={selectParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("select-selector")).toBeInTheDocument();
  });

  it("should render TableDirSelector for product reference", () => {
    const productParameter = { ...baseParameter, reference: "Product" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={productParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("tabledir-selector")).toBeInTheDocument();
  });

  it("should render TableDirSelector for table directory reference", () => {
    const tableDirParameter = { ...baseParameter, reference: "TableDir" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={tableDirParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("tabledir-selector")).toBeInTheDocument();
  });

  it("wraps the selector with the legacy search affix when the metadata carries legacySearchUrl", () => {
    const searchParameter = {
      ...baseParameter,
      reference: "Product",
      selector: { datasourceName: "C_Order", legacySearchUrl: "/info/Product.html" },
    };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={searchParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("legacy-affix")).toHaveAttribute("data-url", "/info/Product.html");
    expect(screen.getByTestId("tabledir-selector")).toBeInTheDocument();
  });

  it("renders the plain selector without the affix when legacySearchUrl is absent", () => {
    const tableDirParameter = {
      ...baseParameter,
      reference: "Product",
      selector: { datasourceName: "C_Order" },
    };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={tableDirParameter} />
      </TestWrapper>
    );

    expect(screen.queryByTestId("legacy-affix")).not.toBeInTheDocument();
    expect(screen.getByTestId("tabledir-selector")).toBeInTheDocument();
  });

  it("hands the selector to the search and add buttons with the tab, process context and launcher", () => {
    const selectorParameter = {
      ...baseParameter,
      reference: "Product",
      selector: { datasourceName: "C_Order", hasTableRelated: true },
    };

    render(
      <TestWrapper>
        <ProcessParameterSelector
          parameter={selectorParameter}
          processId="PROCESS-1"
          tab={{ id: "TAB-1" } as any}
          onOpenProcess={jest.fn()}
        />
      </TestWrapper>
    );

    const actions = screen.getByTestId("selector-actions");
    expect(actions).toHaveAttribute("data-tab", "TAB-1");
    expect(actions).toHaveAttribute("data-process", "PROCESS-1");
    expect(actions).toHaveAttribute("data-can-open", "true");
    expect(screen.getByTestId("tabledir-selector")).toBeInTheDocument();
  });

  it("gives the selector the parameter values as they are when it builds a request", () => {
    const selectorParameter = {
      ...baseParameter,
      dBColumnName: "issotrx",
      name: "Sales Transaction",
      reference: "Product",
      selector: { datasourceName: "C_Order", hasTableRelated: true },
    };
    let formApi: any;
    const LiveWrapper = ({ children }: { children: React.ReactNode }) => {
      const form = useForm({ defaultValues: { "Sales Transaction": false } });
      formApi = form;
      return <FormProvider {...form}>{children}</FormProvider>;
    };
    mockSeenProcessContexts.length = 0;

    render(
      <LiveWrapper>
        <ProcessParameterSelector
          parameter={selectorParameter}
          parameters={{ issotrx: selectorParameter } as any}
          values={{ "Sales Transaction": false }}
          processId="PROCESS-1"
        />
      </LiveWrapper>
    );
    const processContext = mockSeenProcessContexts[mockSeenProcessContexts.length - 1];
    formApi.setValue("Sales Transaction", true);

    expect(processContext.values).toEqual({ issotrx: false });
    expect(processContext.getValues()).toEqual({ issotrx: true });
  });

  it.each([
    [1, "false"],
    [2, "true"],
  ])("hands the values of the origin record to the selector with %s selected", (selectedRecordsCount, isMultiple) => {
    const recordValues = { inpadOrgId: "ORG-1" };

    render(
      <TestWrapper>
        <ProcessParameterSelector
          parameter={{
            ...baseParameter,
            reference: "Product",
            selector: { datasourceName: "Organization", hasTableRelated: true },
          }}
          processId="PROCESS-1"
          recordValues={recordValues}
          selectedRecordsCount={selectedRecordsCount}
        />
      </TestWrapper>
    );

    const actions = screen.getByTestId("selector-actions");
    expect(actions).toHaveAttribute("data-record", JSON.stringify(recordValues));
    expect(actions).toHaveAttribute("data-multiple", isMultiple);
  });

  it("keeps the legacy search affix, without the search and add buttons, when legacySearchUrl exists", () => {
    const searchParameter = {
      ...baseParameter,
      reference: "Product",
      selector: { datasourceName: "C_Order", hasTableRelated: true, legacySearchUrl: "/info/Product.html" },
    };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={searchParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("legacy-affix")).toBeInTheDocument();
    expect(screen.queryByTestId("selector-actions")).not.toBeInTheDocument();
  });

  it("should render QuantitySelector for quantity references", () => {
    const quantityFormats = ["Quantity"];

    quantityFormats.forEach((format, index) => {
      const { unmount } = render(
        <TestWrapper>
          <ProcessParameterSelector parameter={{ ...baseParameter, reference: format, id: `test-quantity-${index}` }} />
        </TestWrapper>
      );

      expect(screen.getByTestId("quantity-selector")).toBeInTheDocument();
      expect(screen.getByTestId("quantity-selector")).toHaveAttribute("type", "number");
      expect(screen.getByTestId("quantity-selector")).toHaveAttribute("step", "any");
      unmount();
    });
  });

  it("should render ListSelector for list reference", () => {
    const listParameter = {
      ...baseParameter,
      reference: "List",
      refList: [
        { id: "1", label: "Option 1", value: "opt1" },
        { id: "2", label: "Option 2", value: "opt2" },
      ],
    };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={listParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("list-selector")).toBeInTheDocument();
  });

  it("should fallback to GenericSelector for list without options", () => {
    const listParameter = { ...baseParameter, reference: "List", refList: [] };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={listParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("generic-selector")).toBeInTheDocument();
  });

  it("should render ImageSelector for image reference", () => {
    const imageParameter = { ...baseParameter, reference: "Image" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={imageParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("image-selector")).toBeInTheDocument();
  });

  it("should render UploadFileSelector for 'Upload File' reference", () => {
    const uploadParameter = { ...baseParameter, reference: "Upload File" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={uploadParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("upload-file-selector")).toBeInTheDocument();
  });

  it("should render UploadFileSelector for 'UploadFile' reference alias", () => {
    const uploadParameter = { ...baseParameter, reference: "UploadFile" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={uploadParameter} />
      </TestWrapper>
    );

    expect(screen.getByTestId("upload-file-selector")).toBeInTheDocument();
  });

  it("hides a field gated by display logic while form values are still loading (no flash)", () => {
    const gatedParameter = { ...baseParameter, displayLogic: "@test_column@==='X'" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={gatedParameter} values={{}} />
      </TestWrapper>
    );

    // displayLogic present + empty values → fail-safe hidden, so nothing renders.
    expect(screen.queryByTestId("generic-selector")).not.toBeInTheDocument();
  });

  it("still renders a field with no display logic while values load (no regression)", () => {
    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={baseParameter} values={{}} />
      </TestWrapper>
    );

    expect(screen.getByTestId("generic-selector")).toBeInTheDocument();
  });

  it("keeps a display-logic field visible when an explicit logic flag says so (precedence)", () => {
    const gatedParameter = { ...baseParameter, displayLogic: "@test_column@==='X'" };

    render(
      <TestWrapper>
        <ProcessParameterSelector
          parameter={gatedParameter}
          values={{}}
          logicFields={{ "Test Parameter.display": true }}
        />
      </TestWrapper>
    );

    expect(screen.getByTestId("generic-selector")).toBeInTheDocument();
  });

  it("should forward onFileChange to UploadFileSelector", () => {
    const onFileChange = jest.fn();
    const uploadParameter = { ...baseParameter, reference: "Upload File" };

    render(
      <TestWrapper>
        <ProcessParameterSelector parameter={uploadParameter} onFileChange={onFileChange} />
      </TestWrapper>
    );

    // Click the trigger button exposed by the mock to simulate an onFileChange call
    fireEvent.click(screen.getByTestId("upload-file-selector-trigger"));
    expect(onFileChange).toHaveBeenCalled();
  });
});
