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

import { formatMessage } from "@/utils/formatMessage";
import type React from "react";
import type { MRT_Row } from "material-react-table";
import { IconButton } from "@workspaceui/componentlibrary/src/components";
import { type UIPattern, type EntityData, UIPattern as UIPatternEnum } from "@workspaceui/api-client/src/api/types";
import { LoadingIndicator } from "./components/LoadingIndicator";
import { generateAriaAttributes } from "./utils/accessibilityUtils";

// Import icons from ComponentLibrary
import EditIcon from "../../../ComponentLibrary/src/assets/icons/edit.svg";
import CheckIcon from "../../../ComponentLibrary/src/assets/icons/check.svg";
import XIcon from "../../../ComponentLibrary/src/assets/icons/x.svg";
import ExternalLinkIcon from "../../../ComponentLibrary/src/assets/icons/external-link.svg";
import AlertCircleIcon from "../../../ComponentLibrary/src/assets/icons/alert-circle.svg";
import { useTranslation } from "@/hooks/useTranslation";

/**
 * Row action buttons. Transparent at rest: the default white circle of the icon button looked like a hover
 * left on over the tinted background of selected rows.
 */
const ROW_ACTION_BUTTON_CLASSES = "w-6 h-6 bg-transparent";

interface ActionsColumnProps {
  /** The table row this actions column belongs to */
  row: MRT_Row<EntityData>;
  /** Whether this row is currently being edited */
  isEditing: boolean;
  /** Whether a save operation is in progress */
  isSaving: boolean;
  /** Whether the row has validation errors */
  hasErrors: boolean;
  /** Validation error messages for this row */
  validationErrors?: Record<string, string | undefined>;
  /** Callback to start editing this row */
  onEdit: () => void;
  /** Callback to save changes to this row */
  onSave: () => void;
  /** Callback to cancel editing this row */
  onCancel: () => void;
  /** Callback to open the full form view for this row */
  /** Callback to open the full form view for this row */
  onOpenForm: () => void;
  /** UI Pattern for permission control */
  uIPattern?: UIPattern;
}

/**
 * ActionsColumn component provides row-level action buttons for inline editing.
 * It conditionally renders different sets of buttons based on the row's editing state:
 * - In read-only mode: Edit and Form View buttons
 * - In edit mode: Save, Cancel buttons, and error indicators
 */
export const ActionsColumn: React.FC<ActionsColumnProps> = ({
  row,
  isEditing,
  isSaving,
  hasErrors,
  validationErrors,
  onEdit,
  onSave,
  onCancel,
  onOpenForm,
  uIPattern,
}) => {
  const { t } = useTranslation();
  const isReadOnly = uIPattern === UIPatternEnum.READ_ONLY;
  const getErrorTooltip = (): string => {
    if (!validationErrors) return "Validation errors present";

    const errorMessages = Object.entries(validationErrors)
      .filter(([_, message]) => message)
      .map(([field, message]) => {
        if (field === "_general") {
          return message;
        }
        return `${field}: ${message}`;
      });

    if (errorMessages.length === 0) return "Validation errors present";

    return errorMessages.join("\n");
  };

  // Check if there are server errors specifically
  const hasServerErrors =
    validationErrors &&
    Object.values(validationErrors).some(
      (error) => error && (error.includes("server") || error.includes("network") || error.includes("constraint"))
    );

  if (isEditing) {
    const saveButtonAttrs = generateAriaAttributes.actionButton(
      t("common.save"),
      String(row.original.id),
      isSaving || hasErrors,
      t("table.actions.rowActionLabel")
    );
    const cancelButtonAttrs = generateAriaAttributes.actionButton(
      t("common.cancel"),
      String(row.original.id),
      isSaving,
      t("table.actions.rowActionLabel")
    );

    return (
      <fieldset
        className="flex items-center justify-center gap-1 min-w-[80px]"
        aria-label={t("table.actions.rowEditingActions")}>
        <IconButton
          onClick={onSave}
          disabled={isSaving || hasErrors}
          title={hasErrors ? t("table.actions.fixValidationErrorsBeforeSaving") : t("common.save")}
          className={`
            ${ROW_ACTION_BUTTON_CLASSES} border border-gray-200
            ${hasErrors ? "text-gray-400 cursor-not-allowed" : "text-green-600 hover:text-green-800 hover:bg-green-200"}
            transition-colors duration-200
          `}
          data-testid={`save-button-${String(row.original.id)}`}
          {...saveButtonAttrs}>
          {isSaving ? (
            <LoadingIndicator size="small" inline data-testid="LoadingIndicator__6c559a" />
          ) : (
            <CheckIcon className="w-4 h-4" data-testid="CheckIcon__6c559a" />
          )}
        </IconButton>
        <IconButton
          onClick={onCancel}
          // Pressing the button must not take the focus from the row: some browsers do not focus a button on
          // click, so the row blur would save the row the user is discarding
          onMouseDown={(event) => event.preventDefault()}
          disabled={isSaving}
          title={t("common.cancel")}
          className={`${ROW_ACTION_BUTTON_CLASSES} border border-gray-200 text-red-600 hover:text-red-800 hover:bg-red-200 transition-colors duration-200`}
          data-testid={`cancel-button-${String(row.original.id)}`}
          {...cancelButtonAttrs}>
          <XIcon className="w-4 h-4" data-testid="XIcon__6c559a" />
        </IconButton>
        {hasErrors && (
          <div
            className={`flex items-center ${hasServerErrors ? "text-orange-500" : "text-red-500"}`}
            title={getErrorTooltip()}
            data-testid={`error-indicator-${String(row.original.id)}`}
            role="alert"
            aria-live="assertive"
            aria-label={formatMessage(t("table.actions.rowValidationErrors"), String(row.original.id))}>
            <AlertCircleIcon className="w-4 h-4" data-testid="AlertCircleIcon__6c559a" />
            {hasServerErrors && <span className="text-xs ml-1 font-medium">{t("table.actions.serverErrorBadge")}</span>}
          </div>
        )}
      </fieldset>
    );
  }

  const editButtonAttrs = generateAriaAttributes.actionButton(
    t("table.actions.editInGrid"),
    String(row.original.id),
    false,
    t("table.actions.rowActionLabel")
  );
  const formButtonAttrs = generateAriaAttributes.actionButton(
    t("table.actions.openFormView"),
    String(row.original.id),
    false,
    t("table.actions.rowActionLabel")
  );

  return (
    <fieldset
      className="flex items-center justify-center gap-1 min-w-[80px]"
      aria-label={t("table.actions.rowActions")}>
      <IconButton
        onClick={onEdit}
        disabled={isReadOnly}
        title={isReadOnly ? t("table.actions.editDisabledReadOnly") : t("table.actions.editInGrid")}
        className={`${ROW_ACTION_BUTTON_CLASSES} ${isReadOnly ? "text-gray-300 cursor-not-allowed" : "text-blue-600"}`}
        data-testid={`edit-button-${String(row.original.id)}`}
        {...editButtonAttrs}>
        <EditIcon className="w-4 h-4" data-testid="EditIcon__6c559a" />
      </IconButton>
      <IconButton
        onClick={onOpenForm}
        title={t("table.actions.openFormView")}
        className={`${ROW_ACTION_BUTTON_CLASSES} text-gray-600`}
        data-testid={`form-button-${String(row.original.id)}`}
        {...formButtonAttrs}>
        <ExternalLinkIcon className="w-4 h-4" data-testid="ExternalLinkIcon__6c559a" />
      </IconButton>
    </fieldset>
  );
};
