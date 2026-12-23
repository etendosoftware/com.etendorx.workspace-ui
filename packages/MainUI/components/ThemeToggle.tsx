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

import { useTranslation } from "@/hooks/useTranslation";
import { setThemeMode, useThemeMode } from "@workspaceui/componentlibrary/src/theme/mode";

/** Same 24px icon box as the other header buttons (alerts, Copilot, settings). */
const ICON_SIZE = 24;
/** Line weight of those icons, which draw their outlines 2px wide. */
const ICON_STROKE = 2;

const SunIcon = () => (
  <svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth={ICON_STROKE} />
    <path
      d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
      stroke="currentColor"
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
    />
  </svg>
);

const MoonIcon = () => (
  <svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.8 6.8 0 0 0 9.8 9.8Z"
      stroke="currentColor"
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Light/dark switch for the top bar. The preference is stored in localStorage. */
export default function ThemeToggle() {
  const { t } = useTranslation();
  const mode = useThemeMode();
  const isDark = mode === "dark";
  const label = isDark ? t("common.switchToLightMode") : t("common.switchToDarkMode");

  return (
    <button
      type="button"
      onClick={() => setThemeMode(isDark ? "light" : "dark")}
      title={label}
      aria-label={label}
      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-(--ui-nav-btn-bg) text-(--ui-text-soft) transition-colors hover:bg-(--color-dynamic-main) hover:text-(--color-baseline-0)"
      data-testid="ThemeToggle__button">
      {isDark ? <SunIcon data-testid="SunIcon__themeToggle" /> : <MoonIcon data-testid="MoonIcon__themeToggle" />}
    </button>
  );
}
