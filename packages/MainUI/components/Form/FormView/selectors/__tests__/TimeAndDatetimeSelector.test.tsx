import { act, render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import type { Field } from "@workspaceui/api-client/src/api/types";
import { setInstallationDatePatterns } from "@workspaceui/componentlibrary/src/utils/dateFormatter";
import { TimeSelector } from "../TimeSelector";
import { DatetimeSelector } from "../DatetimeSelector";

jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const FIELD = { name: "Start Time", hqlName: "startTime", id: "f1", isMandatory: false } as unknown as Field;

const Wrapper = ({ defaults, children }: { defaults: Record<string, unknown>; children: React.ReactNode }) => {
  const methods = useForm({ defaultValues: defaults });
  return <FormProvider {...methods}>{children}</FormProvider>;
};

describe("TimeSelector accessibility", () => {
  it("names the clock button after the picker and its field", () => {
    render(
      <Wrapper defaults={{ startTime: null }}>
        <TimeSelector field={FIELD} />
      </Wrapper>
    );

    expect(screen.getByRole("button", { name: "common.openTimePicker (Start Time)" })).toBeInTheDocument();
  });
});

describe("DatetimeSelector installation pattern", () => {
  afterEach(() => setInstallationDatePatterns(null));

  it("writes the value with the installation date-time pattern, seconds included", async () => {
    setInstallationDatePatterns({ date: "dd-MM-yyyy", dateTime: "dd-MM-yyyy HH:mm:ss" });
    const field = { ...FIELD, name: "Created", hqlName: "created" } as unknown as Field;

    await act(async () => {
      render(
        <Wrapper defaults={{ created: "2025-09-30T14:30:00" }}>
          <DatetimeSelector field={field} />
        </Wrapper>
      );
    });

    expect(screen.getByRole("textbox", { name: "Created" })).toHaveValue("30-09-2025 14:30:00");
  });
});
