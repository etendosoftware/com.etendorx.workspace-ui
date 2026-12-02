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

import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";

jest.mock("../Menus/ProcessMenu", () => ({ __esModule: true, default: () => null }));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/contexts/datasourceContext", () => ({
  useDatasourceContext: () => ({ refetchDatasource: jest.fn() }),
  useGridHasRows: () => undefined,
}));
let mockTabLevel = 1;
jest.mock("@/contexts/tab", () => ({
  useTabContext: () => ({
    tab: { id: "tab-1", entityName: "FIN_Finacc_Transaction", tabLevel: mockTabLevel },
    parentTab: null,
    parentRecord: null,
    hasFormChanges: false,
  }),
}));
jest.mock("@/contexts/ToolbarContext", () => ({
  useToolbarContext: () => ({
    saveButtonState: {},
    isImplicitFilterApplied: false,
    isAdvancedFilterApplied: false,
    formViewRefetch: null,
  }),
}));
jest.mock("@/hooks/useSelected", () => require("../__testUtils__/toolbarMocks").UseSelectedMock);
jest.mock("@/contexts/window", () => ({
  useWindowContext: () => ({
    activeWindow: { navigation: { activeLevels: [], activeTabsByLevel: new Map() } },
    getTabFormState: jest.fn(),
    clearChildrenSelections: jest.fn(),
    getTableState: jest.fn().mockReturnValue({
      filters: [],
      visibility: {},
      sorting: [],
      order: [],
      isImplicitFilterApplied: false,
      advancedCriteria: undefined,
    }),
    getNavigationState: jest.fn().mockReturnValue({
      activeLevels: [],
      activeTabsByLevel: new Map(),
    }),
    setTableFilters: jest.fn(),
    setTableVisibility: jest.fn(),
    setTableSorting: jest.fn(),
    setTableOrder: jest.fn(),
    setTableImplicitFilterApplied: jest.fn(),
    setTableAdvancedCriteria: jest.fn(),
    setNavigationActiveLevels: jest.fn(),
    setNavigationActiveTabsByLevel: jest.fn(),
  }),
}));
jest.mock("@/hooks/Toolbar/useProcessExecution", () => ({
  useProcessExecution: () => ({ executeProcess: jest.fn(), iframeUrl: "" }),
}));
jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
jest.mock("@/hooks/useUserContext", () => ({
  useUserContext: () => ({ token: "tok", session: {}, isSessionSyncLoading: false, isCopilotInstalled: false }),
}));
jest.mock("@/hooks/useSelectedRecord", () => ({
  useSelectedRecord: () => ({ id: "rec-1" }),
}));
jest.mock("@/hooks/useSelectedRecords", () => ({
  useSelectedRecords: () => [],
}));
jest.mock("@/hooks/Toolbar/useToolbar", () => ({
  useToolbar: () => ({
    buttons: [],
    // At least one processButton so the conditional {processButtons.length > 0 && <ProcessMenu>} renders
    processButtons: [
      {
        id: "btn-legacy",
        name: "Post",
        action: "processAction",
        enabled: true,
        visible: true,
        processId: "p1",
        buttonText: "Post",
        buttonRefList: [],
        processInfo: {
          loadFunction: "",
          searchKey: "",
          clientSideValidation: "",
          _entityName: "",
          id: "",
          name: "",
          javaClassName: "",
          parameters: [],
        },
        processAction: { id: "pa-1" },
      },
    ],
    // A button whose read-only logic is true for the selection
    readOnlyProcessButtonIds: new Set(["btn-read-only"]),
    loading: false,
    refetch: jest.fn().mockResolvedValue(undefined),
  }),
}));
jest.mock("@/hooks/Toolbar/useToolbarConfig", () => ({
  useToolbarConfig: () => ({
    handleAction: jest.fn(),
    actionModal: { isOpen: false },
    searchOpen: false,
    setSearchOpen: jest.fn(),
    handleSearch: jest.fn(),
    searchValue: "",
    setSearchValue: jest.fn(),
    confirmAction: null,
    handleConfirm: jest.fn(),
    handleCancelConfirm: jest.fn(),
    closeActionModal: jest.fn(),
  }),
}));

const mockHandleProcessClick = jest.fn();
jest.mock("@/hooks/Toolbar/useProcessButton", () => ({
  useProcessButton: () => ({ handleProcessClick: mockHandleProcessClick }),
}));

jest.mock(
  "@workspaceui/componentlibrary/src/components/IconButton",
  () => require("../__testUtils__/toolbarMocks").IconButtonMock
);
jest.mock(
  "@workspaceui/componentlibrary/src/components/IconButtonWithText",
  () => require("../__testUtils__/toolbarMocks").IconButtonWithTextMock
);
jest.mock("../Modals/EmailSendModal", () => ({ __esModule: true, default: () => null }));
jest.mock("../../ProcessModal/ProcessDefinitionModal", () => ({ __esModule: true, default: () => null }));
// The Classic-page process modal: its onProcessSuccess is what runs when the process ends
let capturedOnProcessSuccess: (() => Promise<void> | void) | undefined;
jest.mock("../../ProcessModal/Iframe", () => ({
  __esModule: true,
  default: ({ onProcessSuccess }: { onProcessSuccess: () => Promise<void> | void }) => {
    capturedOnProcessSuccess = onProcessSuccess;
    return null;
  },
}));

const mockTriggerParentRefreshes = jest.fn().mockResolvedValue(undefined);
jest.mock("@/contexts/TabRefreshContext", () => ({
  useTabRefreshContext: () => ({ triggerParentRefreshes: mockTriggerParentRefreshes }),
}));
jest.mock("@workspaceui/componentlibrary/src/components/ActionModal", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@workspaceui/componentlibrary/src/components/StatusModal/ConfirmModal", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@mui/icons-material/Email", () => ({ __esModule: true, default: () => null }));
jest.mock("../TopToolbar/TopToolbar", () => ({ __esModule: true, default: () => null }));
jest.mock("../SearchPortal", () => ({ __esModule: true, default: () => null }));
jest.mock("@workspaceui/api-client/src/api/metadata", () => ({
  Metadata: { clearToolbarCache: jest.fn(), getCachedWindow: jest.fn() },
}));

import { Toolbar } from "../Toolbar";

describe("Toolbar — what a process run from a tab refreshes (ETC-58)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    capturedOnProcessSuccess = undefined;
    mockTabLevel = 1;
  });

  it("refreshes the parent records after a process run from a child tab", async () => {
    render(<Toolbar windowId="win-1" isFormView={false} />);
    expect(capturedOnProcessSuccess).toBeInstanceOf(Function);

    await act(async () => {
      await capturedOnProcessSuccess?.();
    });

    // Process on a transaction changes the current balance of its account: the account must show it at once
    expect(mockTriggerParentRefreshes).toHaveBeenCalledWith(1);
  });

  it("refreshes every parent level of a deeper tab", async () => {
    mockTabLevel = 2;
    render(<Toolbar windowId="win-1" isFormView={false} />);

    await act(async () => {
      await capturedOnProcessSuccess?.();
    });

    expect(mockTriggerParentRefreshes).toHaveBeenCalledWith(2);
  });

  it("has no parent to refresh after a process run from a header tab", async () => {
    mockTabLevel = 0;
    render(<Toolbar windowId="win-1" isFormView={false} />);

    await act(async () => {
      await capturedOnProcessSuccess?.();
    });

    expect(mockTriggerParentRefreshes).not.toHaveBeenCalled();
  });
});
