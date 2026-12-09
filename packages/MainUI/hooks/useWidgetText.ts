import { useCallback } from "react";
import { useLanguage } from "../contexts/language";
import { toWidgetMessageKey } from "../utils/messageKey";

/**
 * Gives the text of a widget (its title or description) in the language of the user. The widgets are data with their
 * English text; the translation is the backend message of the language, and a text without one is shown as it is.
 * The message of a description is named after the title of its widget, which is given as the third argument.
 */
export const useWidgetText = () => {
  const { language, getLabel: label } = useLanguage();
  // Without a language provider (isolated renders) there is no backend dictionary
  const getLabel = label as ((text: string) => string) | undefined;

  return useCallback(
    (kind: "title" | "description", text: string, title = text): string => {
      const key = text && title && getLabel ? toWidgetMessageKey(kind, title, language ?? undefined) : undefined;
      if (!key || !getLabel) return text;
      const translated = getLabel(key);
      return translated === key ? text : translated;
    },
    [language, getLabel]
  );
};
