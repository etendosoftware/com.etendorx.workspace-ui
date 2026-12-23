/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

"use client";

import { useBackendLabels } from "@/hooks/useBackendLabels";
import { usePrevious } from "@/hooks/usePrevious";
import { useUserStore } from "@/stores/userStore";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import { setNumericFilterFormat } from "@workspaceui/api-client/src/utils/numeric-filter-utils";
import useLocalStorage from "@workspaceui/componentlibrary/src/hooks/useLocalStorage";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { getLanguageFlag } from "../utils/languageFlags";
import { createFormat } from "../utils/ob/format";
import { setInstallationMasks } from "../utils/regionalFormat";
import { setInstallationDatePatterns, setSessionLocale } from "@workspaceui/componentlibrary/src/utils/dateFormatter";
import type { Language, LanguageContextType } from "./types";

export const LanguageContext = createContext({} as LanguageContextType);

export default function LanguageProvider({ children }: React.PropsWithChildren) {
  const [language, setLanguage] = useLocalStorage<Language | null>("language", null);
  const prevLanguage = usePrevious(language);
  const token = useUserStore((state) => state.token);
  const router = useRouter();

  // Declared before useBackendLabels so it runs first: effects fire in declaration order, and
  // Metadata.setLanguage wipes the metadata cache when the language changes. Fetching the labels
  // first would cache them under the previous language key and have them dropped right after.
  useEffect(() => {
    // The names of months and days of the date pickers follow the language of the session
    setSessionLocale(language);
    if (language) {
      Metadata.setLanguage(language);
      const { defaultDecimalSymbol, defaultGroupingSymbol } = createFormat();
      setNumericFilterFormat({ decimalSymbol: defaultDecimalSymbol, groupingSymbol: defaultGroupingSymbol });
    }
  }, [language]);

  // The decimals of each kind of number belong to the installation, not to the language: loaded once per login. A
  // backend without the endpoint keeps the defaults of Classic.
  useEffect(() => {
    if (!token) {
      // Logged out: the next user must not start with the decimals of the previous installation
      setInstallationMasks(null);
      setInstallationDatePatterns(null);
      return;
    }
    let cancelled = false;
    Metadata.getFormats()
      .then((formats) => {
        if (cancelled) return;
        setInstallationMasks(formats.masks);
        setInstallationDatePatterns({ date: formats.dateFormat, dateTime: formats.dateTimeFormat });
      })
      .catch(() => {
        setInstallationMasks(null);
        setInstallationDatePatterns(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const [labels, setLabels] = useBackendLabels(language, token);

  const getFlag = useCallback(
    (lang?: Language | null) => {
      return getLanguageFlag(lang || language);
    },
    [language]
  );

  const getLabel = useCallback((label: string) => labels[label] ?? label, [labels]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      setLabels,
      getFlag,
      prevLanguage,
      getLabel,
    }),
    [language, setLanguage, setLabels, getFlag, prevLanguage, getLabel]
  );

  useEffect(() => {
    if (prevLanguage && language !== prevLanguage) {
      router.push("/");
    }
  }, [language, prevLanguage, router]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => {
  const context = useContext(LanguageContext);

  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }

  return context;
};
