import { translations } from "@workspaceui/componentlibrary/src/locales";
import { formatMessage } from "../formatMessage";
import { toLocalizedMessageKey, toMessageKey } from "../messageKey";

describe("formatMessage", () => {
  it("fills the positional placeholders", () => {
    expect(formatMessage("The size is %0x%1", 10, "ANY")).toBe("The size is 10xANY");
  });

  it("uses a value as many times as its placeholder appears", () => {
    expect(formatMessage("%0 and %0", "a")).toBe("a and a");
  });

  it("leaves a placeholder without a value", () => {
    expect(formatMessage("Add %0 to %1", "x")).toBe("Add x to %1");
  });

  it("returns a text without placeholders as it is", () => {
    expect(formatMessage("Save")).toBe("Save");
  });
});

describe("toMessageKey", () => {
  it("prefixes the key and turns its dots into underscores", () => {
    expect(toMessageKey("login.logoutRedirect")).toBe("ETMETA_login_logoutRedirect");
    expect(toMessageKey("plural_suffix")).toBe("ETMETA_plural_suffix");
  });

  it("uses the shorter name of the keys that do not fit in 60 characters", () => {
    expect(toMessageKey("processModal.middlewareToken.errors.unreadableResponse")).toBe(
      "ETMETA_processModal_middlewareToken_unreadable"
    );
  });

  it("gives every catalog key a search key of at most 60 characters", () => {
    const flat = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
    const keys = flat(translations.en_US);
    expect(keys.length).toBeGreaterThan(700);
    expect(keys.filter((k) => toMessageKey(k).length > 60)).toEqual([]);
  });

  it("gives every catalog key a search key of at most 60 characters in another language", () => {
    const flat = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
    const keys = flat(translations.en_US);
    expect(keys.filter((k) => (toLocalizedMessageKey(k, "es_ES") ?? "").length > 60)).toEqual([]);
  });
});

describe("toLocalizedMessageKey", () => {
  it("puts the language code after the prefix", () => {
    expect(toLocalizedMessageKey("login.title", "es_ES")).toBe("ETMETA_ES_login_title");
    expect(toLocalizedMessageKey("login.title", "fr_FR")).toBe("ETMETA_FR_login_title");
  });

  it("has no message of its own for English or without a language", () => {
    expect(toLocalizedMessageKey("login.title", "en_US")).toBeUndefined();
    expect(toLocalizedMessageKey("login.title")).toBeUndefined();
  });

  it("uses the shorter name of the long keys", () => {
    expect(toLocalizedMessageKey("copilot.assistantSelector.errorNoAssistantsAvailable", "es_ES")).toBe(
      "ETMETA_ES_copilot_assistantSelector_errorNoAssistants"
    );
  });
});
