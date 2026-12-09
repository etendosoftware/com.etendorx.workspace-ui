import { renderHook, act } from "@testing-library/react";
import { useToolbarConfig } from "../useToolbarConfig";
import { expectSessionAwareFetchFor } from "@/utils/tests/sessionAwareFetchMock";

jest.mock(
  "@/utils/session/sessionAwareFetch",
  () => require("@/utils/tests/sessionAwareFetchMock").sessionAwareFetchModule
);
import { useTabContext } from "@/contexts/tab";
import { useWindowStore } from "@/stores/windowStore";
import { useSelectedRecords } from "@/hooks/useSelectedRecords";
import { useSelectedRecord } from "@/hooks/useSelectedRecord";
import { useRecordContext } from "@/hooks/useRecordContext";
import { useTabRefreshContext } from "@/contexts/TabRefreshContext";
import { copyRecordRequest, handleCopyRecordResponse } from "@/utils/processes/toolbar/utils";
import { useTranslation } from "@/hooks/useTranslation";
import { useStatusModal } from "../useStatusModal";
import { useSelected } from "@/hooks/useSelected";
import { useSearch } from "@/contexts/searchContext";
import { useMetadataContext } from "@/hooks/useMetadataContext";
import { useToolbarContext } from "@/contexts/ToolbarContext";
import { useDeleteRecord } from "@/hooks/useDeleteRecord";
import { useUserStore } from "@/stores/userStore";
import { toast } from "sonner";
import { useDatasourceContext } from "@/contexts/datasourceContext";
import { savePreferences } from "@/utils/propertyStore";
import { installLocalStorageMock } from "@/utils/testUtils/localStorageMock";
import { REFRESH_AFTER_DELETION_PREFERENCE } from "@/utils/preferences/refreshAfterDeletion";

// Mock dependencies
jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  },
}));
jest.mock("@/contexts/tab");
jest.mock("@/hooks/useSelectedRecords");
jest.mock("@/hooks/useSelectedRecord");
jest.mock("@/hooks/useRecordContext");
jest.mock("@/contexts/TabRefreshContext");
jest.mock("@/utils/processes/toolbar/utils");
jest.mock("@/hooks/useTranslation");
jest.mock("../useStatusModal");
jest.mock("@/hooks/useSelected");
jest.mock("@/contexts/searchContext");
jest.mock("@/hooks/useMetadataContext");
jest.mock("@/contexts/ToolbarContext");
jest.mock("@/hooks/useDeleteRecord", () => ({
  useDeleteRecord: jest.fn(),
}));
// useUserStore is a Zustand store — set state directly in beforeEach
jest.mock("@/utils/logger");
jest.mock("@/contexts/CurrentWindowContext", () => ({
  useCurrentWindowIdentifier: jest.fn(() => "windowIdentifier1"),
  useCurrentWindowId: jest.fn(() => "window1"),
}));
jest.mock("@/contexts/datasourceContext");

describe("useToolbarConfig", () => {
  const mockTab = {
    id: "tab1",
    entityName: "TestEntity",
    obuiappCloneChildren: false,
    tabLevel: 0,
    window: "window1",
  };

  const mockActiveWindow = {
    windowId: "window1",
    windowIdentifier: "windowIdentifier1",
  };

  const mockT = jest.fn((key) => key);
  const mockShowErrorModal = jest.fn();
  const mockTriggerParentRefreshes = jest.fn();
  const mockSetSelectedRecord = jest.fn();
  const mockSetTabFormState = jest.fn();
  const mockClearSelectedRecord = jest.fn();
  const mockOnRefresh = jest.fn();
  const mockOnShowTableAndForm = jest.fn();
  const mockRefetchDatasource = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    installLocalStorageMock();

    (useDatasourceContext as jest.Mock).mockReturnValue({ refetchDatasource: mockRefetchDatasource });
    (useTabContext as jest.Mock).mockReturnValue({ tab: mockTab });
    // Set Zustand store state with the active window and action spies
    useWindowStore.setState({
      windows: {
        [mockActiveWindow.windowIdentifier]: {
          windowId: mockActiveWindow.windowId,
          windowIdentifier: mockActiveWindow.windowIdentifier,
          isActive: true,
          initialized: true,
          title: "",
          navigation: { activeLevels: [0], activeTabsByLevel: new Map(), initialized: false },
          tabs: {},
        },
      },
      clearSelectedRecord: mockClearSelectedRecord,
      setSelectedRecord: mockSetSelectedRecord,
      setTabFormState: mockSetTabFormState,
    });
    (useSelectedRecords as jest.Mock).mockReturnValue([]);
    (useSelectedRecord as jest.Mock).mockReturnValue(null);
    (useRecordContext as jest.Mock).mockReturnValue({
      contextString: "",
      hasSelectedRecords: false,
      contextItems: [],
    });
    (useTabRefreshContext as jest.Mock).mockReturnValue({
      triggerParentRefreshes: mockTriggerParentRefreshes,
    });
    (useTranslation as jest.Mock).mockReturnValue({ t: mockT });
    (useStatusModal as jest.Mock).mockReturnValue({
      statusModal: { open: false },
      showErrorModal: mockShowErrorModal,
      showConfirmModal: jest.fn(),
      showDeleteSuccessModal: jest.fn(),
    });
    (useSelected as jest.Mock).mockReturnValue({
      graph: { clearSelected: jest.fn(), clearSelectedMultiple: jest.fn() },
    });
    (useSearch as jest.Mock).mockReturnValue({ setSearchQuery: jest.fn() });
    (useMetadataContext as jest.Mock).mockReturnValue({ removeRecord: jest.fn() });
    (useToolbarContext as jest.Mock).mockReturnValue({
      onRefresh: mockOnRefresh,
      onShowTableAndForm: mockOnShowTableAndForm,
    });
    (useDeleteRecord as jest.Mock).mockReturnValue({ deleteRecord: jest.fn(), loading: false });
    useUserStore.setState({ token: "mock-token" });
  });

  it("initializes correctly", () => {
    const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));
    expect(result.current.actionModal.isOpen).toBe(false);
  });

  describe("SHOW_TABLE_AND_FORM", () => {
    it("dispatches to the registered split-view toggle", () => {
      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.handleAction("SHOW_TABLE_AND_FORM");
      });

      expect(mockOnShowTableAndForm).toHaveBeenCalledTimes(1);
    });

    it("does not fall through to the unknown-action warning", () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.handleAction("SHOW_TABLE_AND_FORM");
      });

      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });
  });

  describe("handleCopyRecord", () => {
    it("does nothing if no records are selected", () => {
      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.actionHandlers.COPY_RECORD();
      });

      expect(result.current.actionModal.isOpen).toBe(false);
    });

    it("opens simple confirmation modal when obuiappCloneChildren is false", () => {
      (useSelectedRecords as jest.Mock).mockReturnValue([{ id: "record1" }]);
      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.actionHandlers.COPY_RECORD();
      });

      expect(result.current.actionModal.isOpen).toBe(true);
      expect(result.current.actionModal.buttons).toHaveLength(2);
      expect(result.current.actionModal.buttons[0].label).toBe("common.trueText");
    });

    it("opens complex confirmation modal when obuiappCloneChildren is true", () => {
      (useTabContext as jest.Mock).mockReturnValue({ tab: { ...mockTab, obuiappCloneChildren: true } });
      (useSelectedRecords as jest.Mock).mockReturnValue([{ id: "record1" }]);
      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.actionHandlers.COPY_RECORD();
      });

      expect(result.current.actionModal.isOpen).toBe(true);
      expect(result.current.actionModal.buttons).toHaveLength(3);
      expect(result.current.actionModal.buttons[0].label).toBe("common.clone");
      expect(result.current.actionModal.buttons[1].label).toBe("common.cloneWithChildren");
    });

    it("calls copyRecordRequest and handleCopyRecordResponse on confirmation", async () => {
      (useSelectedRecords as jest.Mock).mockReturnValue([{ id: "record1" }]);
      (copyRecordRequest as jest.Mock).mockResolvedValue({ ok: true, data: {} });

      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.actionHandlers.COPY_RECORD();
      });

      // Click the confirm button (first button)
      await act(async () => {
        await result.current.actionModal.buttons[0].onClick();
      });

      expect(copyRecordRequest).toHaveBeenCalledWith(
        mockTab,
        ["record1"],
        mockActiveWindow.windowId,
        true // Assuming simple clone defaults to true for copyChildren in the implementation logic for "Yes"
      );
      expect(handleCopyRecordResponse).toHaveBeenCalled();
    });

    it("sets new record and navigates to form on onSingleRecord callback without clearing graph selection", async () => {
      const mockClearSelected = jest.fn();
      const mockClearSelectedMultiple = jest.fn();
      (useSelected as jest.Mock).mockReturnValue({
        graph: { clearSelected: mockClearSelected, clearSelectedMultiple: mockClearSelectedMultiple },
      });
      (useSelectedRecords as jest.Mock).mockReturnValue([{ id: "record1" }]);
      (copyRecordRequest as jest.Mock).mockResolvedValue({ ok: true, data: {} });
      (handleCopyRecordResponse as jest.Mock).mockImplementation(({ onSingleRecord }) => {
        onSingleRecord("newRecord123");
      });

      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.actionHandlers.COPY_RECORD();
      });

      await act(async () => {
        await result.current.actionModal.buttons[0].onClick();
      });

      // graph.clearSelected / clearSelectedMultiple must NOT be called in the single-record
      // clone path. Calling them emits "unselected" → table.setRowSelection({}) →
      // useTableSelection → clearSelectedRecord, which wipes the newRecordId from the
      // window context and breaks grid selection on return from form view.
      expect(mockClearSelected).not.toHaveBeenCalled();
      expect(mockClearSelectedMultiple).not.toHaveBeenCalled();

      expect(mockSetSelectedRecord).toHaveBeenCalledWith(mockActiveWindow.windowIdentifier, "tab1", "newRecord123");
      expect(mockSetTabFormState).toHaveBeenCalled();

      // Verify ordering: setSelectedRecord before setTabFormState
      const setSelectedRecordOrder = mockSetSelectedRecord.mock.invocationCallOrder[0];
      const setTabFormStateOrder = mockSetTabFormState.mock.invocationCallOrder[0];
      expect(setSelectedRecordOrder).toBeLessThan(setTabFormStateOrder);
    });

    it("clears graph selection and clears selected record on onMultipleRecords callback", async () => {
      const mockClearSelected = jest.fn();
      const mockClearSelectedMultiple = jest.fn();
      (useSelected as jest.Mock).mockReturnValue({
        graph: { clearSelected: mockClearSelected, clearSelectedMultiple: mockClearSelectedMultiple },
      });
      (useSelectedRecords as jest.Mock).mockReturnValue([{ id: "record1" }, { id: "record2" }]);
      (copyRecordRequest as jest.Mock).mockResolvedValue({ ok: true, data: {} });
      (handleCopyRecordResponse as jest.Mock).mockImplementation(({ onMultipleRecords }) => {
        onMultipleRecords();
      });

      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      act(() => {
        result.current.actionHandlers.COPY_RECORD();
      });

      await act(async () => {
        await result.current.actionModal.buttons[0].onClick();
      });

      // Verify ordering: clearSelectedRecord must come BEFORE graph clears (new correct ordering)
      const clearSelectedRecordOrder = mockClearSelectedRecord.mock.invocationCallOrder[0];
      const clearSelectedOrder = mockClearSelected.mock.invocationCallOrder[0];
      const clearSelectedMultipleOrder = mockClearSelectedMultiple.mock.invocationCallOrder[0];
      expect(clearSelectedRecordOrder).toBeLessThan(clearSelectedOrder);
      expect(clearSelectedRecordOrder).toBeLessThan(clearSelectedMultipleOrder);

      expect(mockClearSelected).toHaveBeenCalledWith(mockTab);
      expect(mockClearSelectedMultiple).toHaveBeenCalledWith(mockTab);
      expect(mockClearSelectedRecord).toHaveBeenCalledWith(mockActiveWindow.windowIdentifier, "tab1");
    });
  });

  describe("EXPORT_CSV", () => {
    const EXPORT_ERROR_KEY = "table.exportError";

    /** Builds a promise whose settlement is controlled by the test. */
    const createDeferred = () => {
      let resolve: () => void = () => {};
      let reject: (reason?: unknown) => void = () => {};
      const promise = new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };

    /** Renders the hook with the given export action registered in the toolbar context. */
    const renderWithExport = (onExportCSV: jest.Mock) => {
      (useToolbarContext as jest.Mock).mockReturnValue({ onRefresh: mockOnRefresh, onExportCSV });
      return renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));
    };

    /** Triggers the export through the toolbar handler without waiting for it to finish. */
    const triggerExport = (result: { current: ReturnType<typeof useToolbarConfig> }) => {
      act(() => {
        result.current.handleAction("EXPORT_CSV");
      });
    };

    it("starts idle", () => {
      const { result } = renderWithExport(jest.fn());
      expect(result.current.isExporting).toBe(false);
    });

    it("keeps the busy state while the export is in progress and clears it on completion", async () => {
      const deferred = createDeferred();
      const onExportCSV = jest.fn(() => deferred.promise);
      const { result } = renderWithExport(onExportCSV);

      triggerExport(result);
      expect(result.current.isExporting).toBe(true);

      await act(async () => {
        deferred.resolve();
      });

      expect(result.current.isExporting).toBe(false);
      expect(onExportCSV).toHaveBeenCalledTimes(1);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("clears the busy state and shows the error message when the export fails", async () => {
      const deferred = createDeferred();
      const { result } = renderWithExport(jest.fn(() => deferred.promise));

      triggerExport(result);
      await act(async () => {
        deferred.reject(new Error("CSV Export failed: boom"));
      });

      expect(result.current.isExporting).toBe(false);
      expect(toast.error).toHaveBeenCalledWith(
        EXPORT_ERROR_KEY,
        expect.objectContaining({ description: expect.anything() })
      );
      const { description } = (toast.error as jest.Mock).mock.calls[0][1];
      expect(description.props.message).toBe("CSV Export failed: boom");
    });

    it("falls back to the translated message when the failure is not an Error", async () => {
      const { result } = renderWithExport(jest.fn(() => Promise.reject("unexpected")));

      await act(async () => {
        result.current.handleAction("EXPORT_CSV");
      });

      expect(result.current.isExporting).toBe(false);
      const { description } = (toast.error as jest.Mock).mock.calls[0][1];
      expect(description.props.message).toBe(EXPORT_ERROR_KEY);
    });

    it("does not leave the busy state hanging after a fast export", async () => {
      const { result } = renderWithExport(jest.fn(() => Promise.resolve()));

      await act(async () => {
        result.current.handleAction("EXPORT_CSV");
      });

      expect(result.current.isExporting).toBe(false);
    });

    it("ignores new triggers while an export is already running", async () => {
      const deferred = createDeferred();
      const onExportCSV = jest.fn(() => deferred.promise);
      const { result } = renderWithExport(onExportCSV);

      triggerExport(result);
      triggerExport(result);
      await act(async () => {
        deferred.resolve();
      });

      expect(onExportCSV).toHaveBeenCalledTimes(1);
    });

    it("clears the busy state when no export action is registered", async () => {
      (useToolbarContext as jest.Mock).mockReturnValue({ onRefresh: mockOnRefresh });
      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      await act(async () => {
        result.current.handleAction("EXPORT_CSV");
      });

      expect(result.current.isExporting).toBe(false);
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe("INITIALIZE_RX_SERVICES", () => {
    beforeEach(() => {
      global.fetch = jest.fn();
    });

    it("calls the API and opens success modal on success", async () => {
      const mockResult = {
        severity: "success",
        text: "Success message",
        refreshGrid: true,
      };

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResult),
      });

      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      await act(async () => {
        await result.current.actionHandlers.INITIALIZE_RX_SERVICES();
      });

      expectSessionAwareFetchFor("InitializeRXServices", true);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("com.etendoerp.etendorx.actionhandler.InitializeRXServices"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer mock-token",
          }),
        })
      );

      expect(toast.success).toHaveBeenCalled();
      expect(mockOnRefresh).toHaveBeenCalled();
    });

    it("opens error modal on API error", async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        text: () => Promise.resolve("API Error"),
      });

      const { result } = renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      await act(async () => {
        await result.current.actionHandlers.INITIALIZE_RX_SERVICES();
      });

      expect(toast.error).toHaveBeenCalled();
    });
  });

  describe("refresh after deletion", () => {
    const DELETED_RECORD_COUNT = 1;

    /**
     * Drives a successful delete to the point where the success modal has been dismissed.
     *
     * `useDeleteRecord` is mocked for this suite, so the hook's `onSuccess` never runs on its own:
     * we capture the callback the hook handed to the mock, invoke it, then invoke the
     * `onAfterClose` it passed to `showDeleteSuccessModal` — which is where the selection is
     * cleared and the preference-gated refetch happens.
     */
    const runDeleteThroughModalClose = () => {
      const showDeleteSuccessModal = jest.fn();
      (useStatusModal as jest.Mock).mockReturnValue({
        statusModal: { open: false },
        showErrorModal: mockShowErrorModal,
        showConfirmModal: jest.fn(),
        showDeleteSuccessModal,
      });

      renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));

      const { onSuccess } = (useDeleteRecord as jest.Mock).mock.calls[0][0];
      act(() => onSuccess(DELETED_RECORD_COUNT));

      const { onAfterClose } = showDeleteSuccessModal.mock.calls[0][1];
      act(() => onAfterClose());
    };

    it("refetches the grid when the preference is enabled for this window", () => {
      savePreferences({ [`${REFRESH_AFTER_DELETION_PREFERENCE}_${mockActiveWindow.windowId}`]: "Y" });

      runDeleteThroughModalClose();

      expect(mockRefetchDatasource).toHaveBeenCalledTimes(1);
      expect(mockRefetchDatasource).toHaveBeenCalledWith(mockTab.id);
    });

    it("refetches the grid when the preference is enabled globally", () => {
      savePreferences({ [REFRESH_AFTER_DELETION_PREFERENCE]: "Y" });

      runDeleteThroughModalClose();

      expect(mockRefetchDatasource).toHaveBeenCalledWith(mockTab.id);
    });

    it("does not refetch when the preference is absent", () => {
      savePreferences({});

      runDeleteThroughModalClose();

      expect(mockRefetchDatasource).not.toHaveBeenCalled();
    });

    it("does not refetch when the preference is disabled", () => {
      savePreferences({ [`${REFRESH_AFTER_DELETION_PREFERENCE}_${mockActiveWindow.windowId}`]: "N" });

      runDeleteThroughModalClose();

      expect(mockRefetchDatasource).not.toHaveBeenCalled();
    });

    it("does not refetch when another window has it enabled", () => {
      savePreferences({ [`${REFRESH_AFTER_DELETION_PREFERENCE}_someOtherWindow`]: "Y" });

      runDeleteThroughModalClose();

      expect(mockRefetchDatasource).not.toHaveBeenCalled();
    });

    it("refetches only after the selection has been cleared", () => {
      savePreferences({ [`${REFRESH_AFTER_DELETION_PREFERENCE}_${mockActiveWindow.windowId}`]: "Y" });

      runDeleteThroughModalClose();

      // The reload must see the post-delete result set, so the single-record rule can act on it.
      expect(mockClearSelectedRecord.mock.invocationCallOrder[0]).toBeLessThan(
        mockRefetchDatasource.mock.invocationCallOrder[0]
      );
    });
  });

  describe("selection after a delete (ETC-60)", () => {
    it("clears the selection as soon as the delete ends, not when the success message goes away", () => {
      const showDeleteSuccessModal = jest.fn();
      const clearSelected = jest.fn();
      const clearSelectedMultiple = jest.fn();
      (useStatusModal as jest.Mock).mockReturnValue({
        statusModal: { open: false },
        showErrorModal: mockShowErrorModal,
        showConfirmModal: jest.fn(),
        showDeleteSuccessModal,
      });
      (useSelected as jest.Mock).mockReturnValue({ graph: { clearSelected, clearSelectedMultiple } });
      renderHook(() => useToolbarConfig({ tabId: "tab1", isFormView: false }));
      const { onSuccess } = (useDeleteRecord as jest.Mock).mock.calls[0][0];

      act(() => onSuccess(1));

      // The message is still on screen (its onAfterClose has not run): the breadcrumb, the selection counter and the
      // child tabs must already have stopped showing the deleted record
      expect(showDeleteSuccessModal).toHaveBeenCalled();
      expect(mockClearSelectedRecord).toHaveBeenCalledWith(mockActiveWindow.windowIdentifier, "tab1");
      expect(clearSelected).toHaveBeenCalledWith(mockTab);
      expect(clearSelectedMultiple).toHaveBeenCalledWith(mockTab);
    });
  });
});
