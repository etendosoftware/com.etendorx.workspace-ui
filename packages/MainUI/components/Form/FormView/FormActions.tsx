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
import { useCallback, useEffect, useRef, useMemo } from "react";
import { useShortcutBindings } from "@/hooks/useShortcutBindings";
import { SHORTCUT_IDS } from "@/utils/keyboard/shortcutIds";
import { useFormContext, useWatch } from "react-hook-form";
import { useToolbarContext } from "@/contexts/ToolbarContext";
import type { SaveOptions } from "@/contexts/ToolbarContext";
import { useFormValidation } from "@/hooks/useFormValidation";
import { useTabContext } from "@/contexts/tab";
import { useTabRefreshContext } from "@/contexts/TabRefreshContext";
import { getAutosavePolicy } from "@/utils/autosave";
import { globalCalloutManager } from "@/services/callouts";
import { logger } from "@/utils/logger";
import type { Tab } from "@workspaceui/api-client/src/api/types";
import { useFormInitializationContext } from "@/contexts/FormInitializationContext";
import { useWindowStore } from "@/stores/windowStore";
import { FormMode } from "@workspaceui/api-client/src/api/types";
import { useCurrentWindowIdentifier } from "@/contexts/CurrentWindowContext";
import { TOOLBAR_ACTION_OWNERS } from "@/utils/toolbar/actionOwnership";
import { DIRTY_SOURCE_KINDS, buildDirtySourceKey } from "@/utils/window/dirtyState";
import { useUnsavedChangesTabGuard } from "@/contexts/UnsavedChangesTabGuard";
import { useTranslation } from "@/hooks/useTranslation";
import { releaseFocusedFormField, restoreFormFieldFocus } from "@/utils/form/focus";
import { isEscapeForOpenLayer } from "@/utils/form/keyboard";

/** Placeholder of the field list in the invalid-URL message. */

/** Field reported by a validation that blocks the save. */
interface InvalidField {
  fieldName: string;
  fieldLabel: string;
}

const joinFieldLabels = (fields: InvalidField[]): string => fields.map((field) => field.fieldLabel).join(", ");

/** Resolves on the next macrotask, once React has applied the state updates of the current event. */
const nextTurn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

interface FormActionsProps {
  tab: Tab;
  onNew: () => void;
  refetch: () => Promise<void>;
  onSave: (options: SaveOptions) => Promise<boolean>;
  discardChanges: () => void;
  showErrorModal: (message: string) => void;
  mode: FormMode;
  isFocused?: boolean;
  isDocumentProcessing?: boolean;
  /** Receives the `hqlName` of the fields that block a save: required ones left empty or invalid URLs. */
  onFieldErrors?: (fieldNames: string[]) => void;
}

export function FormActions({
  tab,
  onNew,
  refetch,
  onSave,
  discardChanges,
  showErrorModal,
  mode,
  isFocused,
  isDocumentProcessing,
  onFieldErrors,
}: FormActionsProps) {
  const formContext = useFormContext();
  const { isDirty } = formContext.formState;

  const windowIdentifier = useCurrentWindowIdentifier();
  const clearTabFormState = useWindowStore((s) => s.clearTabFormState);
  const setWindowDirtySource = useWindowStore((s) => s.setWindowDirtySource);
  const { registerActions, unregisterActions, setSaveButtonState, saveButtonState } = useToolbarContext();
  const { markFormAsChanged, resetFormChanges, hasFormChanges } = useTabContext();
  const { guardTransition } = useUnsavedChangesTabGuard();
  const { triggerParentRefreshes } = useTabRefreshContext();

  useEffect(() => {
    setSaveButtonState((prev) => ({ ...prev, isDocumentProcessing: isDocumentProcessing ?? false }));
    return () => {
      setSaveButtonState((prev) => ({ ...prev, isDocumentProcessing: false }));
    };
  }, [isDocumentProcessing, setSaveButtonState]);
  const { isFormInitializing, isSettingInitialValues } = useFormInitializationContext();

  const { validateRequiredFields, validateLinkFields, validateIntegerFields, requiredFields } = useFormValidation(tab);
  const { t } = useTranslation();

  /** Tells the user why the save is blocked and reveals the offending fields. */
  const reportFieldErrors = useCallback(
    (message: string, fields: InvalidField[]) => {
      showErrorModal(message);
      onFieldErrors?.(fields.map((field) => field.fieldName));
    },
    [showErrorModal, onFieldErrors]
  );

  // Get required field names to watch for changes
  const requiredFieldNames = useMemo(() => requiredFields.map((f) => f.hqlName), [requiredFields]);

  // Watch only the required fields to re-validate when they change
  const requiredValues = useWatch({ name: requiredFieldNames });

  const hasValidatedInitialLoadRef = useRef(false);

  // Update validation state when form data changes
  useEffect(() => {
    const validationResult = validateRequiredFields();
    setSaveButtonState((prev) => ({
      ...prev,
      hasValidationErrors: !validationResult.isValid,
      validationErrors: validationResult.missingFields.map((field) => field.fieldLabel),
    }));

    return () => {
      setSaveButtonState((prev) => ({
        ...prev,
        hasValidationErrors: false,
        isSaving: false,
        validationErrors: [],
      }));
    };
  }, [validateRequiredFields, setSaveButtonState]);

  useEffect(() => {
    if (isDirty) {
      markFormAsChanged();
    } else {
      resetFormChanges();
    }
  }, [isDirty, markFormAsChanged, resetFormChanges]);

  // Report form dirty state to windowStore — read by every unsaved-changes guard
  useEffect(() => {
    const sourceKey = buildDirtySourceKey(DIRTY_SOURCE_KINDS.FORM, tab.id);
    if (windowIdentifier) {
      setWindowDirtySource(windowIdentifier, sourceKey, isDirty);
    }
    return () => {
      if (windowIdentifier) {
        setWindowDirtySource(windowIdentifier, sourceKey, false);
      }
    };
  }, [isDirty, windowIdentifier, tab.id, setWindowDirtySource]);

  useEffect(() => {
    if (isFormInitializing || isSettingInitialValues) {
      return;
    }

    // Wait for all callouts to finish
    const calloutState = globalCalloutManager.getState();
    if (calloutState.isRunning || calloutState.queueLength > 0 || calloutState.pendingCount > 0) {
      hasValidatedInitialLoadRef.current = false;
      return;
    }

    // Form is completely loaded, validate if save button should be enabled
    const validationResult = validateRequiredFields();

    const shouldEnableSave = isDirty || (mode === FormMode.NEW && validationResult.isValid);
    shouldEnableSave ? markFormAsChanged() : resetFormChanges();
    hasValidatedInitialLoadRef.current = true;
  }, [
    isFormInitializing,
    isSettingInitialValues,
    isDirty,
    mode,
    markFormAsChanged,
    resetFormChanges,
    validateRequiredFields,
    requiredValues,
  ]);

  // Reset validation flag when form is re-initialized (e.g., navigating to a different record)
  useEffect(() => {
    if (isFormInitializing) {
      hasValidatedInitialLoadRef.current = false;
    }
  }, [isFormInitializing]);

  // A save that is waiting for the callouts, or running, is the one the user asked for: another request for it
  // (a second Ctrl+S, the Save button) must not save again. A ref, not the button state, because two requests can
  // arrive before the state is rendered.
  const saveInFlightRef = useRef(false);

  const handleSave = useCallback(
    async (options: SaveOptions): Promise<boolean> => {
      if (saveInFlightRef.current) return false;
      saveInFlightRef.current = true;
      // Like Classic's saveRow: leave the field being edited first, so its value is committed and its callout
      // runs (Ctrl+S keeps the focus in the field, the Save button does not), and give it the focus back after
      const focusedControl = releaseFocusedFormField();
      try {
        // Set saving state: the Save button shows it while the save waits for the callouts and runs
        setSaveButtonState((prev) => ({ ...prev, isSaving: true }));

        if (focusedControl) {
          // The values the field commits when it is left reach the form state on the next turn
          await nextTurn();
        }

        // Wait if any callouts are currently running
        const globalCalloutState = globalCalloutManager.getState();
        if (globalCalloutState.isRunning || globalCalloutState.pendingCount > 0 || globalCalloutState.queueLength > 0) {
          logger.info("Waiting for callouts to finish before saving...");
          await globalCalloutManager.waitForIdle();
        }

        // Perform required field validation
        const validationResult = validateRequiredFields();

        if (!validationResult.isValid) {
          const missingFields = joinFieldLabels(validationResult.missingFields);
          reportFieldErrors(
            `The following required fields are missing: ${missingFields}`,
            validationResult.missingFields
          );
          return false;
        }

        const invalidLinkFields = validateLinkFields();
        if (invalidLinkFields.length > 0) {
          const message = formatMessage(t("form.link.invalidUrlFields"), joinFieldLabels(invalidLinkFields));
          reportFieldErrors(message, invalidLinkFields);
          return false;
        }

        const invalidIntegerFields = validateIntegerFields?.() ?? [];
        if (invalidIntegerFields.length > 0) {
          const message = formatMessage(t("form.integer.invalidDecimalFields"), joinFieldLabels(invalidIntegerFields));
          reportFieldErrors(message, invalidIntegerFields);
          return false;
        }

        // Proceed with save if validation passes
        const succeeded = await onSave(options);
        return succeeded;
      } catch (error) {
        logger.error("Error during save operation:", error);
        return false;
      } finally {
        // Clear saving state
        saveInFlightRef.current = false;
        setSaveButtonState((prev) => ({ ...prev, isSaving: false }));
        restoreFormFieldFocus(focusedControl);
      }
    },
    [
      onSave,
      reportFieldErrors,
      setSaveButtonState,
      validateRequiredFields,
      validateLinkFields,
      validateIntegerFields,
      t,
    ]
  );

  /**
   * Saves and, when it succeeded, refreshes the parent records, as Classic does after every save of a child record
   * (ETC-109). The Save button gets that from the toolbar (its save is wrapped with the refresh); Ctrl+S, New and
   * save and close come here directly, so they do it themselves. A failed save changes nothing in the parents.
   */
  const saveAndRefreshParents = useCallback(
    async (options: SaveOptions): Promise<boolean> => {
      const succeeded = await handleSave(options);
      if (succeeded && tab.tabLevel > 0) {
        await triggerParentRefreshes(tab.tabLevel);
      }
      return succeeded;
    },
    [handleSave, tab.tabLevel, triggerParentRefreshes]
  );

  const onReset = useCallback(async () => {
    await refetch();
    resetFormChanges();
  }, [refetch, resetFormChanges]);

  const navigateBack = useCallback(() => {
    if (windowIdentifier) {
      clearTabFormState(windowIdentifier, tab.id);
    }
    resetFormChanges();
  }, [windowIdentifier, clearTabFormState, tab, resetFormChanges]);

  const handleBack = useCallback(() => {
    if (isDirty) {
      // Discard pending changes: re-apply the last-loaded record data (restoring
      // reference-field identifiers) and stay in Form View. This clears the dirty
      // state, so the next Cancel click will navigate back to the grid.
      discardChanges();
      return;
    }
    navigateBack();
  }, [isDirty, discardChanges, navigateBack]);

  /**
   * New autosaves the record being edited before clearing the form, the way Classic's
   * `newDocument` routes through `doActionAfterAutoSave`. A failed save aborts the
   * creation: its own message is already on screen. With Autosave off, or with Show
   * Confirmation Default on, it follows the preferences like any other way of leaving the record.
   */
  const handleNew = useCallback(async () => {
    if (saveButtonState.isSaving) return;
    if (isDirty) {
      const policy = getAutosavePolicy(tab.window);
      if (!policy.autosave || policy.confirm) {
        guardTransition(onNew);
        return;
      }
      // While callouts run the save waits for them, as the Save button does
      const saved = await saveAndRefreshParents({ showModal: true });
      if (!saved) return;
    }
    onNew();
  }, [isDirty, saveAndRefreshParents, onNew, saveButtonState.isSaving, guardTransition, tab.window]);

  // Ctrl+S while callouts are running is not lost: the save waits for them and then saves with the values they left
  const handleKeyboardSave = useCallback(async () => {
    if (saveButtonState.isSaving) return;
    await saveAndRefreshParents({ showModal: true });
  }, [saveAndRefreshParents, saveButtonState.isSaving]);

  const closeForm = useCallback(() => {
    if (saveButtonState.isSaving || saveButtonState.isCalloutLoading) return;
    guardTransition(navigateBack);
  }, [guardTransition, navigateBack, saveButtonState.isSaving, saveButtonState.isCalloutLoading]);

  /**
   * Classic `ToolBar_SaveClose`, shared by `Ctrl+Shift+X` and the status bar close button: saves the
   * pending changes and returns to the grid. A failed save keeps the form open.
   */
  const handleSaveAndClose = useCallback(async () => {
    if (saveButtonState.isSaving) return;
    if (hasFormChanges) {
      const saved = await saveAndRefreshParents({ skipFormStateUpdate: true });
      if (!saved) return;
    }
    navigateBack();
  }, [saveAndRefreshParents, hasFormChanges, navigateBack, saveButtonState.isSaving]);

  // New (Ctrl+D) is bound by the toolbar, whose NEW button resolves to `handleNew` while the form is open.
  useShortcutBindings(
    {
      [SHORTCUT_IDS.TOOLBAR_SAVE]: { handler: handleKeyboardSave, allowInInputs: true },
      [SHORTCUT_IDS.TOOLBAR_SAVE_CLOSE]: { handler: handleSaveAndClose, allowInInputs: true },
      [SHORTCUT_IDS.STATUS_BAR_CLOSE]: {
        handler: closeForm,
        // Like Classic's StatusBar_Close: Escape closes the form saving what is pending, also from inside a field,
        // but not when it belongs to something open on top of it (a field list, a modal, a dialog): that closes first
        allowInInputs: true,
        isInScope: (event) => !isEscapeForOpenLayer(event.target),
      },
    },
    isFocused ?? true
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: actions need to change every Tab change
  useEffect(() => {
    const actions = {
      save: handleSave,
      refresh: onReset,
      back: handleBack,
      new: handleNew,
      discard: discardChanges,
      saveAndClose: handleSaveAndClose,
    };

    registerActions(actions, TOOLBAR_ACTION_OWNERS.FORM);
    // Releasing the bucket on unmount is what makes CANCEL fall back to the
    // tab's own handler once the form pane is gone.
    return () => unregisterActions(TOOLBAR_ACTION_OWNERS.FORM);
  }, [
    registerActions,
    unregisterActions,
    handleSave,
    onReset,
    handleBack,
    handleNew,
    discardChanges,
    handleSaveAndClose,
  ]);

  return null;
}
