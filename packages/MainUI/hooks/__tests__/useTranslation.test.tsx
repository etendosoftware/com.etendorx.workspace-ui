import { renderHook } from "@testing-library/react";
import { useTranslation } from "../useTranslation";

const mockUseLanguage = jest.fn();
jest.mock("../../contexts/language", () => ({ useLanguage: () => mockUseLanguage() }));

const labelsOf =
  (labels: Record<string, string>) =>
  (key: string): string =>
    labels[key] ?? key;

describe("useTranslation", () => {
  it("uses the message of the language of the user first", () => {
    mockUseLanguage.mockReturnValue({
      language: "es_ES",
      getLabel: labelsOf({ ETMETA_login_title: "Log In", ETMETA_ES_login_title: "Iniciar sesión" }),
    });

    expect(renderHook(() => useTranslation()).result.current.t("login.title")).toBe("Iniciar sesión");
  });

  it("uses the base message in English", () => {
    mockUseLanguage.mockReturnValue({
      language: "en_US",
      getLabel: labelsOf({ ETMETA_login_title: "Log In", ETMETA_ES_login_title: "Iniciar sesión" }),
    });

    expect(renderHook(() => useTranslation()).result.current.t("login.title")).toBe("Log In");
  });

  it("uses the base message when the language has none of its own", () => {
    mockUseLanguage.mockReturnValue({ language: "es_ES", getLabel: labelsOf({ ETMETA_login_title: "Log In" }) });

    expect(renderHook(() => useTranslation()).result.current.t("login.title")).toBe("Log In");
  });

  it("falls back to the catalog of the code when the backend has no message", () => {
    mockUseLanguage.mockReturnValue({ language: "es_ES", getLabel: labelsOf({}) });

    expect(renderHook(() => useTranslation()).result.current.t("login.title")).toBe("Iniciar sesión");
  });
});
