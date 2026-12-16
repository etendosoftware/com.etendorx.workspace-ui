import { BUSINESS_PARTNER_TAB_ID, currencyMessage, RECORD_A, RECORD_B } from "@/utils/testUtils/serverMessages";
import { logger } from "@/utils/logger";
import { hasRecordLink, RECORD_LINK_ATTRIBUTES, sanitizeMessageHtml, sanitizeServerMessage } from "../sanitizeHtml";

jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn() } }));

describe("sanitizeMessageHtml", () => {
  it("keeps formatting tags", () => {
    expect(sanitizeMessageHtml("a <b>bold</b> and <br> break")).toBe("a <b>bold</b> and <br> break");
  });

  it("keeps the class attribute on allowed tags", () => {
    expect(sanitizeMessageHtml('<span class="x">y</span>')).toBe('<span class="x">y</span>');
  });

  it("strips <script> entirely", () => {
    const out = sanitizeMessageHtml("hi<script>alert(1)</script>");
    expect(out).not.toContain("<script");
    expect(out).not.toContain("alert(1)");
    expect(out).toContain("hi");
  });

  it("removes <a> tags but preserves their text", () => {
    const out = sanitizeMessageHtml('<a href="javascript:alert(1)" onclick="x()">click</a>');
    expect(out).not.toContain("<a");
    expect(out).not.toContain("href");
    expect(out).not.toContain("onclick");
    expect(out).toContain("click");
  });

  it("drops event handlers and style on allowed tags", () => {
    const out = sanitizeMessageHtml('<span onclick="x()" style="color:red" class="ok">t</span>');
    expect(out).not.toContain("onclick");
    expect(out).not.toContain("style");
    expect(out).toContain('class="ok"');
    expect(out).toContain("t");
  });

  it("returns an empty string for empty input", () => {
    expect(sanitizeMessageHtml("")).toBe("");
  });

  it("leaves plain text untouched", () => {
    expect(sanitizeMessageHtml("Just plain text")).toBe("Just plain text");
  });
});

describe("sanitizeServerMessage", () => {
  const sanitize = (text: string): HTMLElement => {
    const container = document.createElement("div");
    container.append(sanitizeServerMessage(text));
    return container;
  };

  const linkTargets = (text: string) =>
    [...sanitize(text).querySelectorAll("a")].map((link) => [
      link.getAttribute(RECORD_LINK_ATTRIBUTES.TAB_ID),
      link.getAttribute(RECORD_LINK_ATTRIBUTES.RECORD_ID),
    ]);

  beforeEach(() => jest.clearAllMocks());

  it("converts an openDirectTab link and drops its script", () => {
    const html = sanitize(currencyMessage(RECORD_A, "Partner A")).innerHTML;

    expect(linkTargets(currencyMessage(RECORD_A, "Partner A"))).toEqual([[BUSINESS_PARTNER_TAB_ID, RECORD_A]]);
    expect(html).not.toContain("onclick");
    expect(html).not.toContain("href");
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("converts every link of a message", () => {
    const text = `${currencyMessage(RECORD_A, "A")}<br/>${currencyMessage(RECORD_B, "B")}`;

    expect(linkTargets(text)).toEqual([
      [BUSINESS_PARTNER_TAB_ID, RECORD_A],
      [BUSINESS_PARTNER_TAB_ID, RECORD_B],
    ]);
  });

  it("converts the links the Etendo modules write, with double quotes inside the script", () => {
    const text = `<a href='#' style='color:blue' onclick='OB.Utilities.openDirectTab("220", "${RECORD_A}"); return false;'>x</a>`;

    expect(linkTargets(text)).toEqual([["220", RECORD_A]]);
  });

  it("converts a link without a record", () => {
    expect(linkTargets(`<a onclick="OB.Utilities.openDirectTab('220')">x</a>`)).toEqual([["220", null]]);
  });

  it.each([
    ["false", true],
    ["true", false],
  ])("marks whether a link with direct = %s opens the full list", (direct, expected) => {
    const text = `<a onclick="OB.Utilities.openDirectTab('220', 'R1', null, null, null, ${direct})">x</a>`;

    expect(sanitize(text).querySelector("a")?.hasAttribute(RECORD_LINK_ATTRIBUTES.FULL_LIST)).toBe(expected);
  });

  it.each(["https://docs.etendo.software/", "http://wiki.example.com/page", "mailto:help@example.com"])(
    "keeps the external address %s",
    (href) => {
      expect(sanitize(`<a href="${href}">x</a>`).querySelector("a")).toHaveAttribute("href", href);
      expect(logger.warn).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["another onclick", `<a href="#" onclick="window.parent.location.reload()">text</a>`],
    ["a script address", `<a href="javascript:alert(1)">text</a>`],
    ["openDirectTab outside a link", `<span onclick="OB.Utilities.openDirectTab('220','R1')">text</span>`],
  ])("removes %s, keeps its text and names the message in the console", (_case, text) => {
    const content = sanitize(text);

    expect(content).toHaveTextContent("text");
    expect(content.innerHTML).not.toMatch(/onclick|href|data-/);
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), text);
  });

  it("neutralizes the code in the data of a record", () => {
    const content = sanitize(currencyMessage(RECORD_A, `<img src=x onerror="alert(1)">Evil<script>alert(2)</script>`));

    expect(content.innerHTML).not.toMatch(/img|onerror|script/);
    expect(content).toHaveTextContent("Evil");
  });
});

describe("hasRecordLink", () => {
  it.each([
    [currencyMessage(RECORD_A, "A"), true],
    [`<a href="https://docs.etendo.software/">x</a>`, false],
    [undefined, false],
  ])("tells whether %s has a link to a record", (text, expected) => {
    expect(hasRecordLink(text)).toBe(expected);
  });
});
