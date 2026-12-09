import type { SelectOption } from "@/components/Form/FormView/selectors/components/types";
import { useDefaultFirstOption } from "@/hooks/useDefaultFirstOption";
import { ProcessDefaultsReadyContext } from "@/components/ProcessModal/ProcessDefaultsReadyContext";
import type { Field } from "@workspaceui/api-client/src/api/types";
import { act, renderHook } from "@testing-library/react";
import type React from "react";
import { FormProvider, useForm, useFormContext } from "react-hook-form";

const FIELD_NAME = "AD_Org_ID";
const SPAIN_ID = "357947E87C284935AD1D783CF6F099A1";
const SPAIN_LABEL = "Spain";
const USA_ID = "5EFF95EB540740A3B10510D9814EFAD5";
const USA_LABEL = "USA";
const INVALID_ORG = "0";

const ORG_OPTIONS: SelectOption[] = [
  { id: SPAIN_ID, label: SPAIN_LABEL },
  { id: USA_ID, label: USA_LABEL },
];

const buildField = (overrides: Record<string, unknown> = {}): Field =>
  ({
    hqlName: FIELD_NAME,
    name: FIELD_NAME,
    columnName: FIELD_NAME,
    isMandatory: true,
    ...overrides,
  }) as unknown as Field;

interface HarnessProps {
  field: ReturnType<typeof buildField>;
  options: SelectOption[];
  loading: boolean;
  enabled: boolean;
}

/** Runs the hook and exposes the form context so tests can read the resulting value. */
const useHarness = (props: HarnessProps) => {
  useDefaultFirstOption(props);
  return useFormContext();
};

const renderHarness = (props: HarnessProps, defaultValues: Record<string, unknown>) => {
  const Wrapper = ({ children }: { children: React.ReactNode }) => {
    const methods = useForm({ defaultValues });
    return <FormProvider {...methods}>{children}</FormProvider>;
  };
  return renderHook((p: HarnessProps) => useHarness(p), { wrapper: Wrapper, initialProps: props });
};

describe("useDefaultFirstOption", () => {
  it("selects the first option when a mandatory value is not in the options (the '*' org case)", () => {
    const { result } = renderHarness(
      { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true },
      { [FIELD_NAME]: INVALID_ORG }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe(SPAIN_ID);
    expect(result.current.getValues(`${FIELD_NAME}$_identifier`)).toBe(SPAIN_LABEL);
  });

  it("selects the first option when a mandatory value is empty", () => {
    const { result } = renderHarness(
      { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true },
      { [FIELD_NAME]: "" }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe(SPAIN_ID);
  });

  it("keeps a mandatory value that is already a valid option", () => {
    const { result } = renderHarness(
      { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true },
      { [FIELD_NAME]: USA_ID }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe(USA_ID);
  });

  it("does not touch optional fields with an invalid value", () => {
    const { result } = renderHarness(
      { field: buildField({ isMandatory: false }), options: ORG_OPTIONS, loading: false, enabled: true },
      { [FIELD_NAME]: INVALID_ORG }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe(INVALID_ORG);
  });

  it("does nothing outside a process modal (enabled=false)", () => {
    const { result } = renderHarness(
      { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: false },
      { [FIELD_NAME]: INVALID_ORG }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe(INVALID_ORG);
  });

  it("waits for options to load, then applies once", () => {
    const { result, rerender } = renderHarness(
      { field: buildField(), options: [], loading: true, enabled: true },
      { [FIELD_NAME]: INVALID_ORG }
    );

    // Still loading with no options: untouched.
    expect(result.current.getValues(FIELD_NAME)).toBe(INVALID_ORG);

    rerender({ field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true });

    expect(result.current.getValues(FIELD_NAME)).toBe(SPAIN_ID);
  });

  it("is one-shot: a later user edit is never overridden", () => {
    const { result, rerender } = renderHarness(
      { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true },
      { [FIELD_NAME]: INVALID_ORG }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe(SPAIN_ID);

    // The user edits to a value that is not in the (now-stale) options.
    act(() => {
      result.current.setValue(FIELD_NAME, INVALID_ORG);
    });
    rerender({ field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true });

    expect(result.current.getValues(FIELD_NAME)).toBe(INVALID_ORG);
  });
});

describe("useDefaultFirstOption — process defaults (ETP-6344)", () => {
  /** Renders the harness with the process defaults ready or not, as the process modal provides it. */
  const renderWithDefaults = (ready: boolean, defaultValues: Record<string, unknown>) => {
    const Wrapper = ({ children }: { children: React.ReactNode }) => {
      const methods = useForm({ defaultValues });
      return (
        <ProcessDefaultsReadyContext.Provider value={ready}>
          <FormProvider {...methods}>{children}</FormProvider>
        </ProcessDefaultsReadyContext.Provider>
      );
    };
    return renderHook((p: HarnessProps) => useHarness(p), {
      wrapper: Wrapper,
      initialProps: { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true },
    });
  };

  it("does not choose an option while the process defaults have not arrived", () => {
    const { result } = renderWithDefaults(false, { [FIELD_NAME]: "" });

    expect(result.current.getValues(FIELD_NAME)).toBe("");
  });

  it("keeps the default that arrives with the process defaults instead of the first option", () => {
    // The options load first; the server default (the session organization) arrives after them
    const { result, rerender } = renderWithDefaults(false, { [FIELD_NAME]: "" });
    expect(result.current.getValues(FIELD_NAME)).toBe("");

    act(() => {
      result.current.reset({ [FIELD_NAME]: USA_ID }, { keepDirtyValues: true });
    });
    rerender({ field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true });

    expect(result.current.getValues(FIELD_NAME)).toBe(USA_ID);
  });

  it("still chooses the first option once the defaults are ready and the value is empty", () => {
    const { result } = renderWithDefaults(true, { [FIELD_NAME]: "" });

    expect(result.current.getValues(FIELD_NAME)).toBe(SPAIN_ID);
  });
});

describe("useDefaultFirstOption — selectWhenEmpty (ETP-6344)", () => {
  it("leaves an empty value empty when selectWhenEmpty is false (a table parameter without a default)", () => {
    const { result } = renderHarness(
      { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true, selectWhenEmpty: false },
      { [FIELD_NAME]: "" }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe("");
  });

  it("still replaces a value that is not among the options when selectWhenEmpty is false", () => {
    const { result } = renderHarness(
      { field: buildField(), options: ORG_OPTIONS, loading: false, enabled: true, selectWhenEmpty: false },
      { [FIELD_NAME]: INVALID_ORG }
    );

    expect(result.current.getValues(FIELD_NAME)).toBe(SPAIN_ID);
  });
});
