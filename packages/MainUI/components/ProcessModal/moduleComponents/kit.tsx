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
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

/**
 * @fileoverview The `kit` a module component receives (`props.kit`): the stable API of the New UI for components
 * written in module JavaScript (see docs/process/definition/module-components.md).
 *
 * Module files are plain JavaScript the browser runs as is, so they cannot import the New UI packages. Everything a
 * component needs comes from here: React and its hooks, `html` (htm, JSX-like templates without a build), the styled
 * building blocks of the New UI (`ui`), the kernel call and `OB` of the script that opened it, its labels by language,
 * notifications and navigation. Only add members, never change one: customer modules depend on them
 * (`KIT_VERSION` grows when members are added).
 */

import React from "react";
import htm from "htm";
import { toast } from "sonner";
import Button from "@workspaceui/componentlibrary/src/components/Button/Button";
import AlertCircleIcon from "@workspaceui/componentlibrary/src/assets/icons/alert-circle.svg";
import CalendarIcon from "@workspaceui/componentlibrary/src/assets/icons/calendar.svg";
import CheckCircleIcon from "@workspaceui/componentlibrary/src/assets/icons/check-circle.svg";
import CloseIcon from "@workspaceui/componentlibrary/src/assets/icons/x.svg";
import HardDriveIcon from "@workspaceui/componentlibrary/src/assets/icons/hard-drive.svg";
import KeyIcon from "@workspaceui/componentlibrary/src/assets/icons/key.svg";
import MailIcon from "@workspaceui/componentlibrary/src/assets/icons/mail.svg";
import { ToastContent } from "@/components/ToastContent";
import Loading from "@/components/loading";
import type { ModuleComponentScope } from "@/utils/processes/definition/moduleComponentStore";
import {
  BarcodeInputRow,
  ConfirmDialog,
  ErrorAlert,
  FormInput,
  LoadingOverlay,
  ResultMessageModal,
  ValidateButton,
} from "./ProcessModalShared";
import { INITIAL_CONFIRM_DIALOG, parseSmartClientMessage } from "./processModalUtils";

/** Version of the kit API. It grows when members are added; members are never removed or changed. */
export const KIT_VERSION = 1;

/** Language used when a label dictionary has no entry for the user's language. */
const FALLBACK_LANGUAGE = "en";

/** `html`: htm bound to React, so module code writes JSX-like templates (html`<div class="p-4">${text}</div>`). */
export const html = htm.bind(React.createElement);

/** The icons of the New UI a module component can use, by name (`kit.ui.icons.close`). */
export const KIT_ICONS = Object.freeze({
  alertCircle: AlertCircleIcon,
  calendar: CalendarIcon,
  checkCircle: CheckCircleIcon,
  close: CloseIcon,
  hardDrive: HardDriveIcon,
  key: KeyIcon,
  mail: MailIcon,
});

/** A label dictionary: language code (`en`, `es`, or a full `es_ES`) → nested keys → text. */
export type LabelDictionary = Record<string, Record<string, unknown>>;

/** The kinds of notification of {@link ModuleComponentKit.notify}. */
export type NotifyType = "success" | "warning" | "error" | "info";

export interface NotifyOptions {
  type?: NotifyType;
  title: string;
  /** The text below the title. HTML from a server message is rendered as the process messages are. */
  text?: string;
  /** A link below the text that opens a tab on a record (for example "Check status here"). */
  link?: { label: string; tabId: string; recordId: string };
  /** Milliseconds the notification stays; by default it stays until the user closes it. */
  duration?: number;
}

function readPath(source: unknown, path: string): unknown {
  let current = source;
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/**
 * The dictionaries to look a label up in, best first: the full language (`es_ES`), its prefix (`es`), then English.
 *
 * @param language the user's language, as the New UI keeps it (`es_ES`, `en_US`)
 */
export function labelLanguages(language: string | undefined): string[] {
  const full = language || "";
  const prefix = full.split(/[_-]/)[0];
  return [...new Set([full, prefix, `${FALLBACK_LANGUAGE}_US`, FALLBACK_LANGUAGE].filter(Boolean))];
}

/**
 * Builds the label function of a module component: `t("packing.title")` returns the text of the user's language,
 * falling back to English and, when no dictionary has it, to the key itself.
 *
 * @param dictionary the module's texts by language
 * @param language   the user's language
 */
export function createLabels(dictionary: LabelDictionary, language: string | undefined) {
  const languages = labelLanguages(language);
  return (key: string): string => {
    for (const code of languages) {
      const text = readPath(dictionary?.[code], key);
      if (typeof text === "string") return text;
    }
    return key;
  };
}

const TOASTS: Record<NotifyType, (title: string, options: Record<string, unknown>) => unknown> = {
  success: toast.success,
  warning: toast.warning,
  error: toast.error,
  info: toast.info,
};

/**
 * Shows a notification as the process results are shown (the toast of the window), with an optional link that opens
 * a tab on a record.
 *
 * @param options what to show
 * @param openTab opens a tab on a record (the link's action)
 */
export function notify(options: NotifyOptions, openTab: (tabId: string, recordId: string) => void): void {
  const { type = "success", title, text = "", link, duration = Number.POSITIVE_INFINITY } = options;
  const show = TOASTS[type] ?? TOASTS.success;
  show(title, {
    description: (
      <div className="flex flex-col gap-1 mt-1">
        <ToastContent message={text} data-testid="ToastContent__moduleComponent" />
        {link ? (
          <button
            type="button"
            onClick={() => openTab(link.tabId, link.recordId)}
            className="text-(--ui-link) underline hover:brightness-75 font-medium text-left text-sm mt-1">
            {link.label}
          </button>
        ) : null}
      </div>
    ),
    duration,
  });
}

/** What the host knows when it builds the kit of a component. */
export interface ModuleComponentKitDeps {
  scope: ModuleComponentScope;
  language: string;
  userId: string;
  openTab: (tabId: string, recordId: string) => void;
}

/** The `kit` of a module component (see the file overview). */
export interface ModuleComponentKit {
  version: number;
  React: typeof React;
  html: typeof html;
  ui: {
    Button: typeof Button;
    Loading: typeof Loading;
    LoadingOverlay: typeof LoadingOverlay;
    ErrorAlert: typeof ErrorAlert;
    ConfirmDialog: typeof ConfirmDialog;
    ResultMessageModal: typeof ResultMessageModal;
    FormInput: typeof FormInput;
    BarcodeInputRow: typeof BarcodeInputRow;
    ValidateButton: typeof ValidateButton;
    icons: typeof KIT_ICONS;
  };
  utils: {
    parseSmartClientMessage: typeof parseSmartClientMessage;
    INITIAL_CONFIRM_DIALOG: typeof INITIAL_CONFIRM_DIALOG;
  };
  callAction: ModuleComponentScope["callAction"];
  OB: unknown;
  user: { id: string };
  language: string;
  labels: (dictionary: LabelDictionary) => (key: string) => string;
  notify: (options: NotifyOptions) => void;
  openTab: (tabId: string, recordId: string) => void;
}

/**
 * Builds the kit a module component receives.
 *
 * @param deps the opening script's scope and the session data the host reads
 */
export function buildModuleComponentKit(deps: ModuleComponentKitDeps): ModuleComponentKit {
  const { scope, language, userId, openTab } = deps;
  return Object.freeze({
    version: KIT_VERSION,
    React,
    html,
    ui: Object.freeze({
      Button,
      Loading,
      LoadingOverlay,
      ErrorAlert,
      ConfirmDialog,
      ResultMessageModal,
      FormInput,
      BarcodeInputRow,
      ValidateButton,
      icons: KIT_ICONS,
    }),
    utils: Object.freeze({ parseSmartClientMessage, INITIAL_CONFIRM_DIALOG }),
    callAction: scope.callAction,
    OB: scope.OB,
    user: Object.freeze({ id: userId }),
    language,
    labels: (dictionary: LabelDictionary) => createLabels(dictionary, language),
    notify: (options: NotifyOptions) => notify(options, openTab),
    openTab,
  });
}
