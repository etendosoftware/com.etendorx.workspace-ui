import { render, screen } from "@testing-library/react";
import type { Field } from "@workspaceui/api-client/src/api/types";
import { TextAreaInput } from "../TextAreaInput";

const field = { id: "f1", hqlName: "processLog", name: "Process Log", isMandatory: false } as unknown as Field;

describe("TextAreaInput scroll", () => {
  it("lets a read-only text receive the pointer, so a long content can be scrolled", () => {
    render(<TextAreaInput field={field} value="log" readOnly onChange={jest.fn()} />);

    const textarea = screen.getByRole("textbox", { name: "Process Log" });
    expect(textarea).toHaveClass("overflow-y-auto");
    expect(textarea).toHaveClass("pointer-events-auto");
  });

  it("keeps the box around a read-only text from taking the pointer", () => {
    const { container } = render(<TextAreaInput field={field} value="log" readOnly onChange={jest.fn()} />);

    expect(container.querySelector(".pointer-events-none")).toContainElement(screen.getByRole("textbox"));
  });

  it("does not add the pointer class to an editable text", () => {
    render(<TextAreaInput field={field} value="log" onChange={jest.fn()} />);

    expect(screen.getByRole("textbox", { name: "Process Log" })).not.toHaveClass("pointer-events-auto");
  });
});
