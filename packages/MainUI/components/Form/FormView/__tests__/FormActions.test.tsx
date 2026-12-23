import { render, fireEvent, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { TOOLBAR_ACTION_OWNERS } from "@/utils/toolbar/actionOwnership";
import { FormActions } from "../FormActions";
import { globalCalloutManager } from "../../../../services/callouts";
import type { Tab } from "@workspaceui/api-client/src/api/types";
import { useFormValidation } from "@/hooks/useFormValidation";
import { useFormContext } from "react-hook-form";
import { FormMode } from "@workspaceui/api-client/src/api/types";
import en from "@workspaceui/componentlibrary/src/locales/en";
import { FORM_FIELDS_ROOT_ATTRIBUTE, FORM_FIELD_NAME_ATTRIBUTE } from "@/utils/form/focus";

/**
 * Test helpers
 */

// Mock Next.js navigation hooks
const mockReplace = jest.fn();
const mockSearchParams = new URLSearchParams();

const createMockRouter = () => ({
  replace: mockReplace,
  push: jest.fn(),
  back: jest.fn(),
  forward: jest.fn(),
  refresh: jest.fn(),
  prefetch: jest.fn(),
});

const setupSearchParams = (windowId: string) => {
  Array.from(mockSearchParams.keys()).forEach((key) => mockSearchParams.delete(key));
  mockSearchParams.set(`w_${windowId}`, "active");
  mockSearchParams.set(`wi_${windowId}`, windowId);
  mockSearchParams.set(`o_${windowId}`, "1");
};

const createMockTab = (tabId: string, windowId: string, name = "Test Tab"): Tab =>
  ({
    id: tabId,
    name,
    title: name,
    uIPattern: "STD",
    window: { id: windowId, name: "Test Window" },
  }) as unknown as Tab;

const createMockCalloutState = (overrides = {}) => ({
  isRunning: false,
  queueLength: 0,
  pendingCount: 0,
  ...overrides,
});

const createFormActionsProps = (tab: Tab, overrides = {}) => ({
  tab,
  onNew: jest.fn(),
  refetch: jest.fn(),
  onSave: jest.fn(),
  discardChanges: jest.fn(),
  showErrorModal: jest.fn(),
  mode: "EDIT" as const,
  ...overrides,
});

const mockMarkFormAsChanged = jest.fn();
/** `hasFormChanges` reported by the tab context; reset before every test. */
let mockHasFormChanges = false;
const mockResetFormChanges = jest.fn();
const mockRegisterActions = jest.fn();
const mockUnregisterActions = jest.fn();
const mockSetSaveButtonState = jest.fn();
const mockClearTabFormState = jest.fn();
const mockReset = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const mockUseToolbarContext = jest.fn();

/** Transitions the guard captured instead of running, i.e. the prompt is open. */
const heldTransitions: Array<() => void | Promise<void>> = [];
/** Default behaviour: nothing unsaved, so the transition runs immediately. */
const mockGuardTransition = jest.fn((transition: () => void | Promise<void>) => {
  transition();
});
/** Switches the guard to "asking the user": the transition is held back. */
const holdGuardTransition = () => {
  mockGuardTransition.mockImplementation((transition: () => void | Promise<void>) => {
    heldTransitions.push(transition);
  });
};

/** Mocks useFormValidation: by default every required and Link field is valid. */
const mockFormValidation = (overrides: Record<string, unknown> = {}) => {
  (useFormValidation as jest.Mock).mockReturnValue({
    validateRequiredFields: jest.fn(() => ({ isValid: true, missingFields: [] })),
    validateLinkFields: jest.fn(() => []),
    requiredFields: [],
    ...overrides,
  });
};

const renderFormActions = (props: ComponentProps<typeof FormActions>) => {
  return render(<FormActions {...props} />);
};

jest.mock("next/navigation", () => ({
  useRouter: () => createMockRouter(),
  useSearchParams: () => mockSearchParams,
  usePathname: () => "/window",
}));

// Mock de hooks y contextos usados
jest.mock("react-hook-form", () => ({
  useFormContext: jest.fn(),
  useForm: () => ({
    handleSubmit: jest.fn(),
    reset: jest.fn(),
  }),
  useWatch: jest.fn(() => ({})), // Mock useWatch
}));

jest.mock("@/contexts/ToolbarContext", () => ({
  useToolbarContext: jest.fn(),
}));

const mockTriggerParentRefreshes = jest.fn().mockResolvedValue(undefined);
jest.mock("@/contexts/TabRefreshContext", () => ({
  useTabRefreshContext: () => ({ triggerParentRefreshes: mockTriggerParentRefreshes }),
}));

jest.mock("@/contexts/tab", () => ({
  useTabContext: () => ({
    markFormAsChanged: mockMarkFormAsChanged,
    resetFormChanges: mockResetFormChanges,
    hasFormChanges: mockHasFormChanges,
  }),
}));

// The Autosave preferences of the window: Autosave on, no confirmation, unless a test says otherwise
let mockAutosavePolicy = { autosave: true, confirm: false };
jest.mock("@/utils/autosave", () => ({ getAutosavePolicy: () => mockAutosavePolicy }));

jest.mock("@/stores/windowStore", () => ({
  useWindowStore: (selector: (s: any) => any) =>
    selector({
      windows: {
        WIN1: {
          windowId: "WIN1",
          windowIdentifier: "WIN1",
          isActive: true,
          initialized: true,
          title: "",
          navigation: { activeLevels: [0], activeTabsByLevel: new Map(), initialized: false },
          tabs: {},
        },
      },
      clearTabFormState: mockClearTabFormState,
      setWindowDirtySource: jest.fn(),
    }),
}));

jest.mock("@/contexts/CurrentWindowContext", () => ({
  useCurrentWindowIdentifier: jest.fn(() => "WIN1"),
}));

// The guard is exercised through this mock so both branches (let through / ask the user)
// can be asserted without mounting the whole provider tree.
jest.mock("@/contexts/UnsavedChangesTabGuard", () => ({
  useUnsavedChangesTabGuard: () => ({ guardTransition: mockGuardTransition }),
}));

jest.mock("@/contexts/language", () => {
  // Stable references, as the real context keeps them between renders
  const languageContext = { language: "en_US", getLabel: (label: string) => label };
  return { useLanguage: () => languageContext };
});

jest.mock("@/hooks/useFormValidation", () => ({
  useFormValidation: jest.fn(),
}));

jest.mock("@/contexts/FormInitializationContext", () => ({
  useFormInitializationContext: () => ({
    isFormInitializing: false,
    isSettingInitialValues: false,
  }),
}));

jest.mock("@/services/callouts", () => ({
  globalCalloutManager: {
    getState: jest.fn(() => ({
      isRunning: false,
      queueLength: 0,
      pendingCount: 0,
    })),
    waitForIdle: jest.fn(() => Promise.resolve()),
  },
}));

describe("FormActions", () => {
  const mockTab = createMockTab("TAB1", "WIN1");
  const props = createFormActionsProps(mockTab);

  beforeEach(() => {
    jest.clearAllMocks();
    heldTransitions.length = 0;
    mockGuardTransition.mockImplementation((transition: () => void | Promise<void>) => {
      transition();
    });
    setupSearchParams("WIN1");
    // Default toolbar context — not busy, no errors
    // biome-ignore lint/suspicious/noExplicitAny: jest require
    (require("@/contexts/ToolbarContext").useToolbarContext as jest.Mock).mockReturnValue({
      registerActions: mockRegisterActions,
      unregisterActions: mockUnregisterActions,
      setSaveButtonState: mockSetSaveButtonState,
      saveButtonState: {
        isSaving: false,
        isCalloutLoading: false,
        hasValidationErrors: false,
        validationErrors: [],
      },
    });
    // Default mock implementations
    (useFormContext as jest.Mock).mockReturnValue({
      formState: { isDirty: false },
      reset: mockReset,
    });
    mockFormValidation();
  });

  it("renders and registers actions under the form owner", () => {
    renderFormActions(props);
    // The owner is what keeps the grid from clobbering save when both panes are
    // on screen at once (split view).
    expect(mockRegisterActions).toHaveBeenCalledWith(
      {
        save: expect.any(Function),
        refresh: expect.any(Function),
        back: expect.any(Function),
        new: expect.any(Function),
        discard: expect.any(Function),
        saveAndClose: expect.any(Function),
      },
      TOOLBAR_ACTION_OWNERS.FORM
    );
  });

  it("calls validation when callouts are done", () => {
    (globalCalloutManager.getState as jest.Mock).mockReturnValue(createMockCalloutState());

    renderFormActions(props);
    expect(globalCalloutManager.getState).toHaveBeenCalled();
  });

  it("should enable save when NEW mode and defaults are valid", () => {
    // Mock valid form
    mockFormValidation({ requiredFields: [{ hqlName: "active" }] });

    renderFormActions({ ...props, mode: FormMode.NEW });

    // Debería llamar a markFormAsChanged porque es NEW y válido
    expect(mockMarkFormAsChanged).toHaveBeenCalled();
  });

  it("should NOT enable save when EDIT mode even if valid (not dirty)", () => {
    // Mock valid form
    mockFormValidation({ requiredFields: [{ hqlName: "active" }] });

    renderFormActions({ ...props, mode: FormMode.EDIT });

    // No debería marcarse como cambiado en EDIT si no es dirty
    expect(mockMarkFormAsChanged).not.toHaveBeenCalled();
    expect(mockResetFormChanges).toHaveBeenCalled();
  });

  it("should enable save when EDIT mode and isDirty is true", () => {
    // Mock Dirty
    (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true } });

    renderFormActions({ ...props, mode: FormMode.EDIT });

    expect(mockMarkFormAsChanged).toHaveBeenCalled();
  });

  describe("isDocumentProcessing", () => {
    // biome-ignore lint/suspicious/noExplicitAny: jest require
    const toolbarCtx = () => require("@/contexts/ToolbarContext").useToolbarContext as jest.Mock;

    const prevState = {
      isSaving: false,
      isCalloutLoading: false,
      hasValidationErrors: false,
      validationErrors: [],
      isDocumentProcessing: false,
    };

    const setupCtx = () => {
      toolbarCtx().mockReturnValue({
        registerActions: mockRegisterActions,
        unregisterActions: mockUnregisterActions,
        setSaveButtonState: mockSetSaveButtonState,
        saveButtonState: prevState,
      });
    };

    // setSaveButtonState is called with function updaters: (prev) => ({ ...prev, ... })
    // Multiple effects call it; find the one that touched isDocumentProcessing
    const findProcessingUpdate = (expectedValue: boolean) => {
      const calls = mockSetSaveButtonState.mock.calls;
      return calls.some((call) => {
        const updater = call[0];
        if (typeof updater !== "function") return false;
        const result = updater(prevState);
        return result.isDocumentProcessing === expectedValue;
      });
    };

    it("syncs isDocumentProcessing=true into setSaveButtonState", () => {
      setupCtx();
      renderFormActions({ ...props, isDocumentProcessing: true });

      expect(findProcessingUpdate(true)).toBe(true);
    });

    it("syncs isDocumentProcessing=false (default) into setSaveButtonState", () => {
      setupCtx();
      renderFormActions({ ...props });

      expect(findProcessingUpdate(false)).toBe(true);
    });

    it("resets isDocumentProcessing to false on unmount", () => {
      setupCtx();
      const { unmount } = renderFormActions({ ...props, isDocumentProcessing: true });
      mockSetSaveButtonState.mockClear();

      unmount();

      expect(findProcessingUpdate(false)).toBe(true);
    });
  });

  describe("keyboard shortcuts", () => {
    // biome-ignore lint/suspicious/noExplicitAny: jest require
    const toolbarContextMock = () => require("@/contexts/ToolbarContext").useToolbarContext as jest.Mock;

    it("Ctrl+S calls onSave with showModal: true", async () => {
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...props, onSave: mockOnSave });

      fireEvent.keyDown(document, { key: "s", ctrlKey: true });

      await waitFor(() => expect(mockOnSave).toHaveBeenCalledWith({ showModal: true }));
    });

    it("Ctrl+S fires even when an input has focus", async () => {
      const mockOnSave = jest.fn().mockResolvedValue(true);
      const { container } = renderFormActions({ ...props, onSave: mockOnSave });
      const input = document.createElement("input");
      container.appendChild(input);

      fireEvent.keyDown(input, { key: "s", ctrlKey: true });

      await waitFor(() => expect(mockOnSave).toHaveBeenCalled());
    });

    it("Ctrl+S is a no-op when isSaving is true", async () => {
      const mockOnSave = jest.fn().mockResolvedValue(true);
      toolbarContextMock().mockReturnValue({
        registerActions: mockRegisterActions,
        unregisterActions: mockUnregisterActions,
        setSaveButtonState: mockSetSaveButtonState,
        saveButtonState: { isSaving: true, isCalloutLoading: false, hasValidationErrors: false, validationErrors: [] },
      });
      renderFormActions({ ...props, onSave: mockOnSave });

      fireEvent.keyDown(document, { key: "s", ctrlKey: true });

      await new Promise((r) => setTimeout(r, 0));
      expect(mockOnSave).not.toHaveBeenCalled();
    });

    describe("while callouts are running (ETP-6315)", () => {
      // biome-ignore lint/suspicious/noExplicitAny: jest require
      const calloutManager = () => require("@/services/callouts").globalCalloutManager;
      const RUNNING = { isRunning: true, queueLength: 0, pendingCount: 0 };
      const IDLE = { isRunning: false, queueLength: 0, pendingCount: 0 };
      let finishCallouts: () => void;

      beforeEach(() => {
        calloutManager().getState.mockReturnValue(RUNNING);
        calloutManager().waitForIdle.mockImplementation(
          () =>
            new Promise<void>((resolve) => {
              finishCallouts = () => {
                calloutManager().getState.mockReturnValue(IDLE);
                resolve();
              };
            })
        );
        toolbarContextMock().mockReturnValue({
          registerActions: mockRegisterActions,
          unregisterActions: mockUnregisterActions,
          setSaveButtonState: mockSetSaveButtonState,
          saveButtonState: {
            isSaving: false,
            isCalloutLoading: true,
            hasValidationErrors: false,
            validationErrors: [],
          },
        });
      });

      afterEach(() => {
        calloutManager().getState.mockReturnValue(IDLE);
        calloutManager().waitForIdle.mockImplementation(() => Promise.resolve());
      });

      it("Ctrl+S waits for the callouts and then saves", async () => {
        const mockOnSave = jest.fn().mockResolvedValue(true);
        renderFormActions({ ...props, onSave: mockOnSave });

        fireEvent.keyDown(document, { key: "s", ctrlKey: true });

        await waitFor(() => expect(calloutManager().waitForIdle).toHaveBeenCalled());
        expect(mockOnSave).not.toHaveBeenCalled();

        finishCallouts();

        await waitFor(() => expect(mockOnSave).toHaveBeenCalledWith({ showModal: true }));
      });

      it("pressing Ctrl+S several times while it waits saves only once", async () => {
        const mockOnSave = jest.fn().mockResolvedValue(true);
        renderFormActions({ ...props, onSave: mockOnSave });

        fireEvent.keyDown(document, { key: "s", ctrlKey: true });
        fireEvent.keyDown(document, { key: "s", ctrlKey: true });
        fireEvent.keyDown(document, { key: "s", ctrlKey: true });
        await waitFor(() => expect(calloutManager().waitForIdle).toHaveBeenCalled());
        finishCallouts();

        await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
        await new Promise((r) => setTimeout(r, 0));
        expect(mockOnSave).toHaveBeenCalledTimes(1);
        expect(calloutManager().waitForIdle).toHaveBeenCalledTimes(1);
      });

      it("shows the saving state on the Save button from the moment it is requested until it ends", async () => {
        const mockOnSave = jest.fn().mockResolvedValue(true);
        renderFormActions({ ...props, onSave: mockOnSave });

        fireEvent.keyDown(document, { key: "s", ctrlKey: true });
        await waitFor(() => expect(calloutManager().waitForIdle).toHaveBeenCalled());

        const isSavingUpdates = () =>
          mockSetSaveButtonState.mock.calls
            .map(([update]) => update({ isSaving: undefined }).isSaving)
            .filter((value) => value !== undefined);
        expect(isSavingUpdates()).toEqual([true]);

        finishCallouts();

        await waitFor(() => expect(isSavingUpdates()).toEqual([true, false]));
      });

      it("a save that fails after waiting reports its error and can be requested again", async () => {
        const mockOnSave = jest.fn().mockResolvedValue(false);
        renderFormActions({ ...props, onSave: mockOnSave });

        fireEvent.keyDown(document, { key: "s", ctrlKey: true });
        await waitFor(() => expect(calloutManager().waitForIdle).toHaveBeenCalled());
        finishCallouts();
        await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(1));
        await new Promise((r) => setTimeout(r, 0));

        calloutManager().getState.mockReturnValue(IDLE);
        fireEvent.keyDown(document, { key: "s", ctrlKey: true });

        await waitFor(() => expect(mockOnSave).toHaveBeenCalledTimes(2));
      });

      it("New saves the dirty record after the callouts, then creates the new one", async () => {
        const mockOnSave = jest.fn().mockResolvedValue(true);
        const mockOnNew = jest.fn();
        (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true }, reset: mockReset });
        renderFormActions({ ...props, onSave: mockOnSave, onNew: mockOnNew });
        const registeredActions = mockRegisterActions.mock.calls.at(-1)[0];

        const done = registeredActions.new();
        await waitFor(() => expect(calloutManager().waitForIdle).toHaveBeenCalled());
        expect(mockOnNew).not.toHaveBeenCalled();
        finishCallouts();
        await done;

        expect(mockOnSave).toHaveBeenCalledTimes(1);
        expect(mockOnNew).toHaveBeenCalledTimes(1);
      });
    });

    /** Runs the `new` action FormActions registers for the toolbar NEW button (Ctrl+D). */
    const runRegisteredNew = async () => {
      const registeredActions = mockRegisterActions.mock.calls.at(-1)[0];
      await registeredActions.new();
    };

    describe("with the focus still in a form field (ETC-53)", () => {
      const calloutManager = () => require("@/services/callouts").globalCalloutManager;
      const IDLE = { isRunning: false, queueLength: 0, pendingCount: 0 };

      /** A form field whose control has the focus, as when the user types and presses a save shortcut. */
      const renderFocusedField = (container: HTMLElement): HTMLInputElement => {
        const root = document.createElement("div");
        root.setAttribute(FORM_FIELDS_ROOT_ATTRIBUTE, "");
        root.innerHTML = `<div ${FORM_FIELD_NAME_ATTRIBUTE}="quantity"><input /></div>`;
        container.appendChild(root);
        const input = root.querySelector("input") as HTMLInputElement;
        input.focus();
        return input;
      };

      /** Records the order of the field blur and the save. */
      const trackBlurAndSave = (input: HTMLInputElement) => {
        const events: string[] = [];
        input.addEventListener("blur", () => events.push("blur"));
        const onSave = jest.fn(async () => {
          events.push("save");
          return true;
        });
        return { events, onSave };
      };

      /** Renders the form actions with a focused field, tracking the field blur and the save. */
      const renderWithFocusedField = () => {
        const { container, rerender } = renderFormActions(props);
        const input = renderFocusedField(container);
        const tracked = trackBlurAndSave(input);
        rerender(<FormActions {...props} onSave={tracked.onSave} />);
        return { input, ...tracked };
      };

      afterEach(() => {
        calloutManager().getState.mockReturnValue(IDLE);
        calloutManager().waitForIdle.mockImplementation(() => Promise.resolve());
        mockHasFormChanges = false;
      });

      it("Ctrl+S leaves the field before saving and gives it the focus back", async () => {
        const { input, events } = renderWithFocusedField();

        fireEvent.keyDown(input, { key: "s", ctrlKey: true });

        await waitFor(() => expect(events).toEqual(["blur", "save"]));
        await waitFor(() => expect(document.activeElement).toBe(input));
      });

      it("waits for the callout the field runs when it is left, then saves", async () => {
        let finishCallout = () => {};
        const { input, onSave } = renderWithFocusedField();
        // Leaving the field queues its callout
        input.addEventListener("blur", () => {
          calloutManager().getState.mockReturnValue({ ...IDLE, queueLength: 1 });
          calloutManager().waitForIdle.mockImplementation(
            () =>
              new Promise<void>((resolve) => {
                finishCallout = resolve;
              })
          );
        });

        fireEvent.keyDown(input, { key: "s", ctrlKey: true });

        await waitFor(() => expect(calloutManager().waitForIdle).toHaveBeenCalled());
        expect(onSave).not.toHaveBeenCalled();

        finishCallout();

        await waitFor(() => expect(onSave).toHaveBeenCalledWith({ showModal: true }));
      });

      it("Ctrl+Shift+X leaves the field before saving", async () => {
        mockHasFormChanges = true;
        const { input, events } = renderWithFocusedField();

        fireEvent.keyDown(input, { key: "X", code: "KeyX", ctrlKey: true, shiftKey: true });

        await waitFor(() => expect(events).toEqual(["blur", "save"]));
      });
    });

    it("Ctrl+N no longer creates a record: New is the toolbar's Ctrl+D", async () => {
      const mockOnNew = jest.fn();
      renderFormActions({ ...props, onNew: mockOnNew });

      fireEvent.keyDown(document, { key: "n", ctrlKey: true });

      await new Promise((r) => setTimeout(r, 0));
      expect(mockOnNew).not.toHaveBeenCalled();
    });

    it("New calls onNew without saving when the form is clean", async () => {
      const mockOnNew = jest.fn();
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...props, onNew: mockOnNew, onSave: mockOnSave });

      await runRegisteredNew();

      expect(mockOnNew).toHaveBeenCalledTimes(1);
      expect(mockOnSave).not.toHaveBeenCalled();
    });

    it("New autosaves the dirty record before creating a new one", async () => {
      (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true } });
      const mockOnNew = jest.fn();
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...props, onNew: mockOnNew, onSave: mockOnSave });

      await runRegisteredNew();

      expect(mockOnSave).toHaveBeenCalledWith({ showModal: true });
      expect(mockOnNew).toHaveBeenCalledTimes(1);
    });

    it("New does NOT create a new record when the autosave fails", async () => {
      (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true } });
      const mockOnNew = jest.fn();
      const mockOnSave = jest.fn().mockResolvedValue(false);
      renderFormActions({ ...props, onNew: mockOnNew, onSave: mockOnSave });

      await runRegisteredNew();

      expect(mockOnSave).toHaveBeenCalled();
      expect(mockOnNew).not.toHaveBeenCalled();
    });

    describe("New with the Autosave preferences (ETP-6302)", () => {
      afterEach(() => {
        mockAutosavePolicy = { autosave: true, confirm: false };
      });

      it("with Autosave off it does not save: the guard asks the user before creating the new record", async () => {
        mockAutosavePolicy = { autosave: false, confirm: false };
        (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true } });
        const mockOnNew = jest.fn();
        const mockOnSave = jest.fn().mockResolvedValue(true);
        mockGuardTransition.mockImplementation(() => {});
        renderFormActions({ ...props, onNew: mockOnNew, onSave: mockOnSave });

        await runRegisteredNew();

        expect(mockGuardTransition).toHaveBeenCalledWith(mockOnNew);
        expect(mockOnSave).not.toHaveBeenCalled();
        expect(mockOnNew).not.toHaveBeenCalled();
      });

      it("with Show Confirmation Default on it goes through the guard that asks first", async () => {
        mockAutosavePolicy = { autosave: true, confirm: true };
        (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true } });
        const mockOnNew = jest.fn();
        const mockOnSave = jest.fn().mockResolvedValue(true);
        mockGuardTransition.mockImplementation(() => {});
        renderFormActions({ ...props, onNew: mockOnNew, onSave: mockOnSave });

        await runRegisteredNew();

        expect(mockGuardTransition).toHaveBeenCalledWith(mockOnNew);
        expect(mockOnSave).not.toHaveBeenCalled();
      });

      it("with a clean form it creates the record whatever the preferences say", async () => {
        mockAutosavePolicy = { autosave: false, confirm: false };
        const mockOnNew = jest.fn();
        renderFormActions({ ...props, onNew: mockOnNew });

        await runRegisteredNew();

        expect(mockOnNew).toHaveBeenCalledTimes(1);
        expect(mockGuardTransition).not.toHaveBeenCalledWith(mockOnNew);
      });
    });

    describe("Ctrl+Shift+X (save and close)", () => {
      const pressSaveAndClose = (target: EventTarget = document) =>
        fireEvent.keyDown(target, { key: "X", code: "KeyX", ctrlKey: true, shiftKey: true });

      afterEach(() => {
        mockHasFormChanges = false;
      });

      it("returns to the grid without saving when there is nothing to save", async () => {
        const mockOnSave = jest.fn().mockResolvedValue(true);
        renderFormActions({ ...props, onSave: mockOnSave });

        pressSaveAndClose();

        await waitFor(() => expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB1"));
        expect(mockOnSave).not.toHaveBeenCalled();
      });

      it("saves the changes and then returns to the grid, even from a text field", async () => {
        mockHasFormChanges = true;
        const mockOnSave = jest.fn().mockResolvedValue(true);
        const { container } = renderFormActions({ ...props, onSave: mockOnSave });
        const input = document.createElement("input");
        container.appendChild(input);

        pressSaveAndClose(input);

        await waitFor(() => expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB1"));
        expect(mockOnSave).toHaveBeenCalledWith({ skipFormStateUpdate: true });
      });

      it("is the action the status bar close button runs", async () => {
        mockHasFormChanges = true;
        const mockOnSave = jest.fn().mockResolvedValue(true);
        renderFormActions({ ...props, onSave: mockOnSave });

        await mockRegisterActions.mock.calls.at(-1)[0].saveAndClose();

        expect(mockOnSave).toHaveBeenCalledWith({ skipFormStateUpdate: true });
        expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB1");
      });

      it("keeps the form open when the save fails", async () => {
        mockHasFormChanges = true;
        const mockOnSave = jest.fn().mockResolvedValue(false);
        renderFormActions({ ...props, onSave: mockOnSave });

        pressSaveAndClose();

        await waitFor(() => expect(mockOnSave).toHaveBeenCalled());
        expect(mockClearTabFormState).not.toHaveBeenCalled();
      });

      it("is a no-op while saving", async () => {
        toolbarContextMock().mockReturnValue({
          registerActions: mockRegisterActions,
          unregisterActions: mockUnregisterActions,
          setSaveButtonState: mockSetSaveButtonState,
          saveButtonState: {
            isSaving: true,
            isCalloutLoading: false,
            hasValidationErrors: false,
            validationErrors: [],
          },
        });
        renderFormActions(props);

        pressSaveAndClose();

        await new Promise((r) => setTimeout(r, 0));
        expect(mockClearTabFormState).not.toHaveBeenCalled();
      });
    });

    it("Escape goes back through the guard, without saving on its own", async () => {
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...props, onSave: mockOnSave });

      fireEvent.keyDown(document, { key: "Escape" });

      await new Promise((r) => setTimeout(r, 0));
      expect(mockGuardTransition).toHaveBeenCalledTimes(1);
      expect(mockOnSave).not.toHaveBeenCalled();
      expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB1");
    });

    describe("Escape inside a field and with layers open (ETC-34)", () => {
      afterEach(() => {
        document.body.innerHTML = "";
      });

      it("goes back also when the focus is inside a field, like Classic's StatusBar_Close", async () => {
        renderFormActions(props);
        const input = document.createElement("input");
        document.body.appendChild(input);
        input.focus();

        fireEvent.keyDown(input, { key: "Escape" });

        await new Promise((r) => setTimeout(r, 0));
        expect(mockGuardTransition).toHaveBeenCalledTimes(1);
        expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB1");
      });

      it("leaves the key to a field whose list is expanded", async () => {
        renderFormActions(props);
        const wrapper = document.createElement("div");
        wrapper.setAttribute("aria-expanded", "true");
        const input = document.createElement("input");
        wrapper.appendChild(input);
        document.body.appendChild(wrapper);

        fireEvent.keyDown(input, { key: "Escape" });

        await new Promise((r) => setTimeout(r, 0));
        expect(mockGuardTransition).not.toHaveBeenCalled();
        expect(mockClearTabFormState).not.toHaveBeenCalled();
      });

      it("leaves the key to an open dialog", async () => {
        renderFormActions(props);
        const dialog = document.createElement("div");
        dialog.setAttribute("role", "dialog");
        document.body.appendChild(dialog);

        fireEvent.keyDown(document, { key: "Escape" });

        await new Promise((r) => setTimeout(r, 0));
        expect(mockGuardTransition).not.toHaveBeenCalled();
      });
    });

    it("Escape does NOT go back while the guard is asking the user", async () => {
      holdGuardTransition();
      renderFormActions(props);

      fireEvent.keyDown(document, { key: "Escape" });

      await new Promise((r) => setTimeout(r, 0));
      expect(mockGuardTransition).toHaveBeenCalledTimes(1);
      expect(mockClearTabFormState).not.toHaveBeenCalled();
    });

    it("Escape goes back once the held transition is released", async () => {
      holdGuardTransition();
      renderFormActions(props);

      fireEvent.keyDown(document, { key: "Escape" });
      await new Promise((r) => setTimeout(r, 0));
      await heldTransitions[0]();

      expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB1");
    });

    it("Escape is a no-op when isSaving is true", async () => {
      toolbarContextMock().mockReturnValue({
        registerActions: mockRegisterActions,
        unregisterActions: mockUnregisterActions,
        setSaveButtonState: mockSetSaveButtonState,
        saveButtonState: { isSaving: true, isCalloutLoading: false, hasValidationErrors: false, validationErrors: [] },
      });
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...props, onSave: mockOnSave });

      fireEvent.keyDown(document, { key: "Escape" });

      await new Promise((r) => setTimeout(r, 0));
      expect(mockGuardTransition).not.toHaveBeenCalled();
      expect(mockOnSave).not.toHaveBeenCalled();
      expect(mockClearTabFormState).not.toHaveBeenCalled();
    });

    it("Escape is a no-op when isCalloutLoading is true", async () => {
      toolbarContextMock().mockReturnValue({
        registerActions: mockRegisterActions,
        unregisterActions: mockUnregisterActions,
        setSaveButtonState: mockSetSaveButtonState,
        saveButtonState: { isSaving: false, isCalloutLoading: true, hasValidationErrors: false, validationErrors: [] },
      });
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...props, onSave: mockOnSave });

      fireEvent.keyDown(document, { key: "Escape" });

      await new Promise((r) => setTimeout(r, 0));
      expect(mockGuardTransition).not.toHaveBeenCalled();
      expect(mockOnSave).not.toHaveBeenCalled();
      expect(mockClearTabFormState).not.toHaveBeenCalled();
    });
  });

  /** Makes the required-field validation fail for the given fields. */
  const mockMissingFields = (missingFields: Array<{ fieldName: string; fieldLabel: string }>) => {
    mockFormValidation({
      validateRequiredFields: jest.fn(() => ({ isValid: false, missingFields })),
      requiredFields: missingFields.map(({ fieldName }) => ({ hqlName: fieldName })),
    });
  };

  const pressSaveShortcut = () => fireEvent.keyDown(document, { key: "s", ctrlKey: true });

  it("shows error modal when required fields are missing on save", async () => {
    mockMissingFields([{ fieldName: "name", fieldLabel: "Name" }]);

    const mockShowErrorModal = jest.fn();
    renderFormActions({ ...props, showErrorModal: mockShowErrorModal });

    pressSaveShortcut();

    await waitFor(() => expect(mockShowErrorModal).toHaveBeenCalledWith(expect.stringContaining("Name")));
  });

  describe("onFieldErrors", () => {
    it("reports the hqlName of every missing required field when the save is blocked", async () => {
      mockMissingFields([
        { fieldName: "name", fieldLabel: "Name" },
        { fieldName: "project", fieldLabel: "Project" },
      ]);
      const onFieldErrors = jest.fn();
      renderFormActions({ ...props, onFieldErrors });

      pressSaveShortcut();

      await waitFor(() => expect(onFieldErrors).toHaveBeenCalledWith(["name", "project"]));
      expect(props.onSave).not.toHaveBeenCalled();
    });

    it("is not called when the validation passes", async () => {
      const onFieldErrors = jest.fn();
      renderFormActions({ ...props, onFieldErrors });

      pressSaveShortcut();

      await waitFor(() => expect(props.onSave).toHaveBeenCalled());
      expect(onFieldErrors).not.toHaveBeenCalled();
    });

    it("blocks the save and reveals the Link fields that do not hold a valid URL", async () => {
      mockFormValidation({
        validateLinkFields: jest.fn(() => [{ fieldName: "url", fieldLabel: "URL", isValid: false }]),
      });
      const mockShowErrorModal = jest.fn();
      const onFieldErrors = jest.fn();
      renderFormActions({ ...props, showErrorModal: mockShowErrorModal, onFieldErrors });

      pressSaveShortcut();

      await waitFor(() => expect(onFieldErrors).toHaveBeenCalledWith(["url"]));
      expect(mockShowErrorModal).toHaveBeenCalledWith(en.form.link.invalidUrlFields.replace("%0", "URL"));
      expect(props.onSave).not.toHaveBeenCalled();
    });

    it("still shows the error when no handler is provided", async () => {
      mockMissingFields([{ fieldName: "name", fieldLabel: "Name" }]);
      const mockShowErrorModal = jest.fn();
      renderFormActions({ ...props, showErrorModal: mockShowErrorModal });

      pressSaveShortcut();

      await waitFor(() => expect(mockShowErrorModal).toHaveBeenCalledTimes(1));
    });
  });

  it("calls refetch and resetFormChanges on refresh action", async () => {
    const mockRefetch = jest.fn().mockResolvedValue(undefined);
    renderFormActions({ ...props, refetch: mockRefetch });

    const registeredActions = mockRegisterActions.mock.calls[0][0];
    await registeredActions.refresh();

    expect(mockRefetch).toHaveBeenCalled();
    expect(mockResetFormChanges).toHaveBeenCalled();
  });

  describe("refreshing the parent records after a save (ETC-109)", () => {
    const childTab = { ...createMockTab("TAB2", "WIN1", "Lines"), tabLevel: 1 } as unknown as Tab;
    const childProps = createFormActionsProps(childTab);

    afterEach(() => {
      mockHasFormChanges = false;
    });

    it("Ctrl+S refreshes the parents once the line is saved", async () => {
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...childProps, onSave: mockOnSave });

      fireEvent.keyDown(document, { key: "s", ctrlKey: true });

      await waitFor(() => expect(mockTriggerParentRefreshes).toHaveBeenCalledWith(1));
      expect(mockTriggerParentRefreshes).toHaveBeenCalledTimes(1);
    });

    it("New refreshes the parents after saving the line it leaves", async () => {
      (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true } });
      const mockOnNew = jest.fn();
      renderFormActions({ ...childProps, onNew: mockOnNew, onSave: jest.fn().mockResolvedValue(true) });

      await mockRegisterActions.mock.calls.at(-1)[0].new();

      expect(mockTriggerParentRefreshes).toHaveBeenCalledWith(1);
      expect(mockOnNew).toHaveBeenCalledTimes(1);
    });

    it("save and close (the close button) refreshes the parents before returning to the grid", async () => {
      mockHasFormChanges = true;
      renderFormActions({ ...childProps, onSave: jest.fn().mockResolvedValue(true) });

      await mockRegisterActions.mock.calls.at(-1)[0].saveAndClose();

      expect(mockTriggerParentRefreshes).toHaveBeenCalledWith(1);
      expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB2");
    });

    it("does not change the parents when the save fails", async () => {
      mockHasFormChanges = true;
      (useFormContext as jest.Mock).mockReturnValue({ formState: { isDirty: true } });
      renderFormActions({ ...childProps, onSave: jest.fn().mockResolvedValue(false) });

      fireEvent.keyDown(document, { key: "s", ctrlKey: true });
      await mockRegisterActions.mock.calls.at(-1)[0].saveAndClose();
      await mockRegisterActions.mock.calls.at(-1)[0].new();

      expect(mockTriggerParentRefreshes).not.toHaveBeenCalled();
    });

    it("does not refresh anything in the main tab: it has no parent", async () => {
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({
        ...createFormActionsProps({ ...mockTab, tabLevel: 0 } as unknown as Tab),
        onSave: mockOnSave,
      });

      fireEvent.keyDown(document, { key: "s", ctrlKey: true });

      await waitFor(() => expect(mockOnSave).toHaveBeenCalled());
      expect(mockTriggerParentRefreshes).not.toHaveBeenCalled();
    });

    it("the Save button does not refresh twice: its refresh is the toolbar's, not this one's", async () => {
      const mockOnSave = jest.fn().mockResolvedValue(true);
      renderFormActions({ ...childProps, onSave: mockOnSave });

      await mockRegisterActions.mock.calls.at(-1)[0].save({ showModal: true });

      expect(mockOnSave).toHaveBeenCalledWith({ showModal: true });
      expect(mockTriggerParentRefreshes).not.toHaveBeenCalled();
    });
  });

  describe("cancel (back) action", () => {
    it("discards changes and stays in Form View when the form is dirty", () => {
      (useFormContext as jest.Mock).mockReturnValue({
        formState: { isDirty: true },
        reset: mockReset,
      });
      const discardChanges = jest.fn();
      renderFormActions({ ...props, discardChanges });

      const registeredActions = mockRegisterActions.mock.calls[0][0];
      registeredActions.back();

      // Re-applies the last-loaded record data (restoring identifiers)...
      expect(discardChanges).toHaveBeenCalledTimes(1);
      // ...and does NOT navigate away (stays in Form View).
      expect(mockClearTabFormState).not.toHaveBeenCalled();
    });

    it("navigates to Grid View when the form is clean", () => {
      (useFormContext as jest.Mock).mockReturnValue({
        formState: { isDirty: false },
        reset: mockReset,
      });
      const discardChanges = jest.fn();
      renderFormActions({ ...props, discardChanges });

      const registeredActions = mockRegisterActions.mock.calls[0][0];
      registeredActions.back();

      // Clean form -> navigate back to the grid...
      expect(mockClearTabFormState).toHaveBeenCalledWith("WIN1", "TAB1");
      // ...and does NOT re-initialize the form.
      expect(discardChanges).not.toHaveBeenCalled();
    });

    it("does not re-register actions when the form context object identity changes on re-render", () => {
      // react-hook-form's FormProvider builds its context value from spread props,
      // so useFormContext() returns a NEW object every render while `reset` stays
      // referentially stable. The back handler must depend on the stable `reset`,
      // not the whole context object, or the action-registration effect re-fires
      // every render -> infinite update loop ("Maximum update depth exceeded").
      (useFormContext as jest.Mock).mockImplementation(() => ({
        formState: { isDirty: false },
        reset: mockReset,
      }));

      const { rerender } = renderFormActions(props);
      expect(mockRegisterActions).toHaveBeenCalledTimes(1);

      rerender(<FormActions {...props} />);

      expect(mockRegisterActions).toHaveBeenCalledTimes(1);
    });
  });

  describe("action ownership", () => {
    // Without this cleanup, the toolbar's CANCEL kept pointing at the unmounted
    // form's handler instead of falling back to the tab's own navigation.
    it("releases the form owner bucket on unmount", () => {
      const { unmount } = renderFormActions(props);
      expect(mockUnregisterActions).not.toHaveBeenCalled();

      unmount();

      expect(mockUnregisterActions).toHaveBeenCalledWith(TOOLBAR_ACTION_OWNERS.FORM);
    });
  });
});
