import ReactDOM from "react-dom";
import { render, screen, fireEvent, act } from "@testing-library/react";
import Tooltip from "../index";

jest.useFakeTimers();

describe("Tooltip", () => {
  afterEach(() => {
    jest.clearAllTimers();
  });

  it("renders children without title", () => {
    render(
      <Tooltip>
        <button>Hover me</button>
      </Tooltip>
    );
    expect(screen.getByRole("button", { name: "Hover me" })).toBeInTheDocument();
  });

  it("renders children when title is provided", () => {
    render(
      <Tooltip title="My tooltip">
        <button>Hover me</button>
      </Tooltip>
    );
    expect(screen.getByRole("button", { name: "Hover me" })).toBeInTheDocument();
  });

  it("does not show tooltip content initially", () => {
    render(
      <Tooltip title="My tooltip">
        <button>Hover me</button>
      </Tooltip>
    );
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("shows tooltip after mouse enter and delay", () => {
    render(
      <Tooltip title="Test tooltip">
        <button>Hover me</button>
      </Tooltip>
    );

    const wrapper = screen.getByRole("button").parentElement!;
    fireEvent.mouseEnter(wrapper);

    act(() => {
      jest.advanceTimersByTime(600);
    });

    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    expect(screen.getByText("Test tooltip")).toBeInTheDocument();
  });

  it("hides tooltip after mouse leave", () => {
    render(
      <Tooltip title="Test tooltip">
        <button>Hover me</button>
      </Tooltip>
    );

    const wrapper = screen.getByRole("button").parentElement!;
    fireEvent.mouseEnter(wrapper);

    act(() => {
      jest.advanceTimersByTime(600);
    });

    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    fireEvent.mouseLeave(wrapper);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  /** Renders a tooltip around a button and moves the pointer onto it. */
  const renderHovered = () => {
    render(
      <Tooltip title="Test tooltip">
        <button type="button">Hover me</button>
      </Tooltip>
    );
    const trigger = screen.getByRole("button");
    fireEvent.mouseEnter(trigger.parentElement as HTMLElement);
    return trigger;
  };

  const waitShowDelay = () =>
    act(() => {
      jest.advanceTimersByTime(600);
    });

  it("hides a visible tooltip when the trigger is pressed", () => {
    const trigger = renderHovered();
    waitShowDelay();

    fireEvent.mouseDown(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("does not open the tooltip when the trigger is pressed before the delay ends", () => {
    const trigger = renderHovered();
    fireEvent.mouseDown(trigger);
    waitShowDelay();

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("does not show tooltip when disabled", () => {
    render(
      <Tooltip title="Disabled tooltip" disabled>
        <button>Hover me</button>
      </Tooltip>
    );

    const wrapper = screen.getByRole("button").parentElement!;
    fireEvent.mouseEnter(wrapper);

    act(() => {
      jest.advanceTimersByTime(600);
    });

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("applies containerClassName", () => {
    render(
      <Tooltip title="Test" containerClassName="custom-container">
        <span>Child</span>
      </Tooltip>
    );
    const wrapper = screen.getByText("Child").parentElement;
    expect(wrapper?.className).toContain("custom-container");
  });

  it("renders with position prop top", () => {
    render(
      <Tooltip title="Top tooltip" position="top">
        <button>Button</button>
      </Tooltip>
    );
    const wrapper = screen.getByRole("button").parentElement!;
    fireEvent.mouseEnter(wrapper);
    act(() => {
      jest.advanceTimersByTime(600);
    });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });

  it("renders with position prop left", () => {
    render(
      <Tooltip title="Left tooltip" position="left">
        <button>Button</button>
      </Tooltip>
    );
    const wrapper = screen.getByRole("button").parentElement!;
    fireEvent.mouseEnter(wrapper);
    act(() => {
      jest.advanceTimersByTime(600);
    });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });

  it("renders with position prop right", () => {
    render(
      <Tooltip title="Right tooltip" position="right">
        <button>Button</button>
      </Tooltip>
    );
    const wrapper = screen.getByRole("button").parentElement!;
    fireEvent.mouseEnter(wrapper);
    act(() => {
      jest.advanceTimersByTime(600);
    });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });
});

describe("Tooltip near the viewport edge", () => {
  it("stays inside the screen and points the arrow at the trigger", () => {
    jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const isTooltip = this.getAttribute("role") === "tooltip";
      const rect = isTooltip
        ? { top: 0, left: 0, width: 200, height: 30 }
        : { top: 100, left: window.innerWidth - 30, width: 20, height: 20 };
      return { ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height } as DOMRect;
    });

    render(
      <Tooltip title="Next Record (Alt+Shift+PgDn)">
        <button type="button">Next</button>
      </Tooltip>
    );
    fireEvent.mouseEnter(screen.getByRole("button"));
    act(() => {
      jest.advanceTimersByTime(600);
    });

    const tooltip = screen.getByRole("tooltip");
    const arrow = tooltip.querySelector<HTMLElement>(".rotate-45");
    expect(tooltip.style.left).toBe(`${window.innerWidth - 208}px`);
    expect(arrow?.style.left).toBe("188px"); // trigger center (innerWidth - 20) - tooltip left

    jest.restoreAllMocks();
  });
});

describe("Tooltip multiline", () => {
  const MULTILINE_TITLE = "Role: Admin\nClient: F&B";

  /**
   * Hovers the trigger long enough for the tooltip to show and returns its text box.
   *
   * @param multiline the value of the prop under test, or undefined to omit it
   * @returns the element holding the title
   */
  const showTitleBox = (multiline?: boolean) => {
    render(
      <Tooltip title={MULTILINE_TITLE} multiline={multiline}>
        <button type="button">Profile</button>
      </Tooltip>
    );
    fireEvent.mouseEnter(screen.getByRole("button"));
    act(() => {
      jest.advanceTimersByTime(600);
    });
    return screen.getByText(
      (_content, element) => element?.textContent === MULTILINE_TITLE && !element.children.length
    );
  };

  it("keeps the line breaks of the title when multiline is set", () => {
    expect(showTitleBox(true)).toHaveClass("whitespace-pre-line");
  });

  it("does not change the default tooltips", () => {
    expect(showTitleBox()).not.toHaveClass("whitespace-pre-line");
  });

  describe("keyboard (ETP-6304)", () => {
    const SHOW_DELAY = 600;

    it("shows the tooltip when the button gets the focus from the keyboard", () => {
      render(
        <Tooltip title="Keyboard tip">
          <button type="button">Open</button>
        </Tooltip>
      );
      act(() => screen.getByRole("button", { name: "Open" }).focus());
      act(() => {
        jest.advanceTimersByTime(SHOW_DELAY);
      });
      expect(screen.getByRole("tooltip")).toHaveTextContent("Keyboard tip");
    });

    it("hides the tooltip when the focus leaves", () => {
      render(
        <Tooltip title="Keyboard tip">
          <button type="button">Open</button>
        </Tooltip>
      );
      const button = screen.getByRole("button", { name: "Open" });
      act(() => button.focus());
      act(() => {
        jest.advanceTimersByTime(SHOW_DELAY);
      });
      act(() => button.blur());
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("hides the tooltip with Escape without moving the focus", () => {
      render(
        <Tooltip title="Keyboard tip">
          <button type="button">Open</button>
        </Tooltip>
      );
      const button = screen.getByRole("button", { name: "Open" });
      act(() => button.focus());
      act(() => {
        jest.advanceTimersByTime(SHOW_DELAY);
      });
      fireEvent.keyDown(button, { key: "Escape" });
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      expect(button).toHaveFocus();
    });

    it("keeps the Escape that hides the tooltip from reaching the rest of the page", () => {
      const onPageEscape = jest.fn();
      document.addEventListener("keydown", onPageEscape);
      render(
        <Tooltip title="Keyboard tip">
          <button type="button">Open</button>
        </Tooltip>
      );
      const button = screen.getByRole("button", { name: "Open" });
      act(() => button.focus());
      act(() => {
        jest.advanceTimersByTime(SHOW_DELAY);
      });

      fireEvent.keyDown(button, { key: "Escape" });
      expect(onPageEscape).not.toHaveBeenCalled();

      // with no tooltip showing, Escape is left to the page
      fireEvent.keyDown(button, { key: "Escape" });
      expect(onPageEscape).toHaveBeenCalledTimes(1);
      document.removeEventListener("keydown", onPageEscape);
    });

    it("takes the Escape before a modal that listens for it in the capture phase (ETC-97)", () => {
      const onModalEscape = jest.fn();
      document.addEventListener("keydown", onModalEscape, true);
      render(
        <Tooltip title="Keyboard tip">
          <button type="button">Open</button>
        </Tooltip>
      );
      const button = screen.getByRole("button", { name: "Open" });
      act(() => button.focus());
      act(() => {
        jest.advanceTimersByTime(SHOW_DELAY);
      });

      fireEvent.keyDown(button, { key: "Escape" });
      expect(onModalEscape).not.toHaveBeenCalled();

      fireEvent.keyDown(button, { key: "Escape" });
      expect(onModalEscape).toHaveBeenCalledTimes(1);
      document.removeEventListener("keydown", onModalEscape, true);
    });

    it("leaves Escape to the page when the tooltip shows because of the pointer, not the focus", () => {
      const onPageEscape = jest.fn();
      document.addEventListener("keydown", onPageEscape);
      render(
        <Tooltip title="Hover tip">
          <button type="button">Open</button>
        </Tooltip>
      );
      const button = screen.getByRole("button", { name: "Open" });
      fireEvent.mouseEnter(button.parentElement as HTMLElement);
      act(() => {
        jest.advanceTimersByTime(SHOW_DELAY);
      });
      expect(screen.getByRole("tooltip")).toBeInTheDocument();

      fireEvent.keyDown(document.body, { key: "Escape" });

      expect(onPageEscape).toHaveBeenCalledTimes(1);
      document.removeEventListener("keydown", onPageEscape);
    });
  });
});

describe("Tooltip only when truncated", () => {
  const LONG_NAME = "Update Product Characteristics";

  /**
   * Renders the tooltip around a text with the given widths (jsdom computes no layout), hovers it
   * and lets the show delay pass.
   */
  const hoverText = (scrollWidth: number, clientWidth: number) => {
    render(
      <Tooltip title={LONG_NAME} onlyWhenTruncated>
        <span>{LONG_NAME}</span>
      </Tooltip>
    );
    const text = screen.getByText(LONG_NAME);
    Object.defineProperty(text, "scrollWidth", { configurable: true, value: scrollWidth });
    Object.defineProperty(text, "clientWidth", { configurable: true, value: clientWidth });
    fireEvent.mouseEnter(text.parentElement as HTMLElement);
    act(() => {
      jest.advanceTimersByTime(600);
    });
  };

  it("shows the whole text when it is cut by the ellipsis", () => {
    hoverText(240, 160);
    expect(screen.getByRole("tooltip")).toHaveTextContent(LONG_NAME);
  });

  it("shows nothing when the text fits", () => {
    hoverText(160, 160);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});

describe("Tooltip with a computed title", () => {
  const SHOW_DELAY = 600;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const waitShowDelay = () =>
    act(() => {
      jest.advanceTimersByTime(SHOW_DELAY);
    });

  /** Renders a field whose tooltip is computed, and returns the mock that computes it. */
  const renderField = (title: string) => {
    const resolveTitle = jest.fn((_wrapper: HTMLElement, _trigger: string) => title);
    render(
      <Tooltip resolveTitle={resolveTitle} containerClassName="field">
        <input aria-label="Name" />
        {ReactDOM.createPortal(<button type="button">Option</button>, document.body)}
      </Tooltip>
    );
    const input = screen.getByRole("textbox");
    return { resolveTitle, input, wrapper: input.parentElement as HTMLElement };
  };

  it("computes the title for the pointer and silences the native title of the ancestors", () => {
    const { resolveTitle, wrapper } = renderField("Full text");

    fireEvent.mouseEnter(wrapper);
    expect(wrapper).toHaveAttribute("title", "");
    waitShowDelay();

    expect(resolveTitle).toHaveBeenCalledWith(wrapper, "hover");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Full text");
  });

  it("computes the title for the keyboard focus", () => {
    const { resolveTitle, input, wrapper } = renderField("Full text");

    act(() => input.focus());
    waitShowDelay();

    expect(resolveTitle).toHaveBeenCalledWith(wrapper, "focus");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Full text");
  });

  it("shows the title the content has when the delay ends", () => {
    const { resolveTitle, wrapper } = renderField("Old value");

    fireEvent.mouseEnter(wrapper);
    resolveTitle.mockReturnValue("New value");
    waitShowDelay();

    expect(screen.getByRole("tooltip")).toHaveTextContent("New value");
  });

  it("shows nothing and leaves the native title alone when there is no title", () => {
    const { wrapper } = renderField("");

    fireEvent.mouseEnter(wrapper);
    waitShowDelay();

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(wrapper).not.toHaveAttribute("title");
    expect(wrapper).toHaveClass("field");
    expect(wrapper).not.toHaveClass("group");
  });

  it("does not show when the focus comes from a press on the field", () => {
    const { input } = renderField("Full text");

    fireEvent.mouseDown(input);
    act(() => input.focus());
    waitShowDelay();

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("shows again for the keyboard after a press", () => {
    const { input } = renderField("Full text");
    fireEvent.mouseDown(input);
    waitShowDelay();

    act(() => input.focus());
    waitShowDelay();

    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });

  it("ignores the pointer and the focus inside a popup the content has opened", () => {
    const { resolveTitle } = renderField("Full text");
    const option = screen.getByRole("button", { name: "Option" });

    fireEvent.mouseEnter(option);
    act(() => option.focus());
    waitShowDelay();

    expect(resolveTitle).not.toHaveBeenCalled();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
