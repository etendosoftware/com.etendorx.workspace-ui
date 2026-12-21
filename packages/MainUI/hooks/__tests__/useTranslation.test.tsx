import { renderHook } from "@testing-library/react";
import { useTranslation } from "../useTranslation";

const mockUseLanguage = jest.fn();
jest.mock("../../contexts/language", () => ({ useLanguage: () => mockUseLanguage() }));

const labelsOf =
  (labels: Record<string, string>) =>
  (key: string): string =>
    labels[key] ?? key;

describe("useTranslation", () => {
  // Like in Classic: the backend answers the message in the language of the user (AD_MESSAGE_TRL), or the base one
  it("uses the text the backend answers for the message", () => {
    mockUseLanguage.mockReturnValue({
      language: "es_ES",
      getLabel: labelsOf({ ETMETA_login_title: "Iniciar sesión" }),
    });

    expect(renderHook(() => useTranslation()).result.current.t("login.title")).toBe("Iniciar sesión");
  });

  it("does not look for a message of its own for the language: the base message is the text without a translation", () => {
    mockUseLanguage.mockReturnValue({
      language: "es_ES",
      getLabel: labelsOf({ ETMETA_login_title: "Log In", ETMETA_ES_login_title: "Iniciar sesión" }),
    });

    expect(renderHook(() => useTranslation()).result.current.t("login.title")).toBe("Log In");
  });

  it("falls back to the base text of the catalog of the code, never to another language", () => {
    mockUseLanguage.mockReturnValue({ language: "es_ES", getLabel: labelsOf({}) });

    expect(renderHook(() => useTranslation()).result.current.t("login.title")).toBe("Login");
  });
});
