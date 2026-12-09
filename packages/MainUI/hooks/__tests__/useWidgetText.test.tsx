import { renderHook } from "@testing-library/react";
import { useWidgetText } from "../useWidgetText";
import { toWidgetMessageKey } from "../../utils/messageKey";

const mockUseLanguage = jest.fn();
jest.mock("../../contexts/language", () => ({ useLanguage: () => mockUseLanguage() }));

const labelsOf =
  (labels: Record<string, string>) =>
  (key: string): string =>
    labels[key] ?? key;

describe("toWidgetMessageKey", () => {
  it("builds the key from the kind and the English text in camel case", () => {
    expect(toWidgetMessageKey("title", "My Favorites", "es_ES")).toBe("ETMETA_ES_widget_title_myFavorites");
    expect(toWidgetMessageKey("title", "Payment Out - Awaiting Execution", "es_ES")).toBe(
      "ETMETA_ES_widget_title_paymentOutAwaitingExecution"
    );
  });

  it("has no message of its own for English", () => {
    expect(toWidgetMessageKey("title", "My Favorites", "en_US")).toBeUndefined();
    expect(toWidgetMessageKey("title", "My Favorites")).toBeUndefined();
  });
});

describe("useWidgetText", () => {
  it("answers the message of the language", () => {
    mockUseLanguage.mockReturnValue({
      language: "es_ES",
      getLabel: labelsOf({ ETMETA_ES_widget_title_myFavorites: "Mis favoritos" }),
    });

    expect(renderHook(() => useWidgetText()).result.current("title", "My Favorites")).toBe("Mis favoritos");
  });

  it("names the message of a description after the title of the widget", () => {
    mockUseLanguage.mockReturnValue({
      language: "es_ES",
      getLabel: labelsOf({ ETMETA_ES_widget_description_myFavorites: "Muestra tus favoritos" }),
    });

    expect(renderHook(() => useWidgetText()).result.current("description", "Shows favorites", "My Favorites")).toBe(
      "Muestra tus favoritos"
    );
  });

  it("shows the text as it is when there is no message, or in English", () => {
    mockUseLanguage.mockReturnValue({ language: "es_ES", getLabel: labelsOf({}) });
    expect(renderHook(() => useWidgetText()).result.current("title", "My Custom Widget")).toBe("My Custom Widget");

    mockUseLanguage.mockReturnValue({
      language: "en_US",
      getLabel: labelsOf({ ETMETA_ES_widget_title_myFavorites: "Mis favoritos" }),
    });
    expect(renderHook(() => useWidgetText()).result.current("title", "My Favorites")).toBe("My Favorites");
  });

  it("works without a language provider", () => {
    mockUseLanguage.mockReturnValue({ language: "es_ES" });

    expect(renderHook(() => useWidgetText()).result.current("title", "My Favorites")).toBe("My Favorites");
  });
});
