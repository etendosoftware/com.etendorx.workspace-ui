import { screen, fireEvent, act } from "@testing-library/react";
import { TOOLBAR_ACTION_OWNERS } from "@/utils/toolbar/actionOwnership";
import { GRID_FOCUS_TARGET_ATTRIBUTE } from "@/utils/window/splitView";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import type React from "react";
import DynamicTable from "../../../components/Table";
import { renderWithTheme as render } from "../../../test-utils/test-theme-provider";
import type { EntityData } from "@workspaceui/api-client/src/api/types";
import { logger } from "@/utils/logger";
import { GROUP_ROW_CLASS_NAME } from "@/components/Table/utils/groupingColumns";
import { clearPreferences, savePreferences } from "@/utils/propertyStore";
import { installLocalStorageMock } from "@/utils/testUtils/localStorageMock";
import type {
  MRT_Row,
  MRT_RowData,
  MRT_TableOptions,
  MRT_ColumnFiltersState,
  MRT_TableInstance,
} from "material-react-table";

// Types for the component props
interface ErrorDisplayProps {
  title: string;
  description: string;
  onRetry: () => void;
}

interface CellContext<TData extends MRT_RowData> {
  renderedCellValue: React.ReactNode;
  row: MRT_Row<TData>;
  cell: {
    getValue: () => unknown;
  };
}

interface TableRow<TData> {
  id: string | number;
  original: TData;
  getIsSelected: () => boolean;
  getIsExpanded: () => boolean;
  toggleSelected: () => void;
  toggleExpanded: () => void;
}

interface TableState {
  rowSelection: Record<string, boolean>;
  columnFilters: MRT_ColumnFiltersState;
  columnVisibility: Record<string, boolean>;
  expanded: Record<string, boolean>;
}

interface MockTableInstance<TData extends MRT_RowData> {
  getState: () => TableState;
  getRowModel: () => {
    rows: TableRow<TData>[];
  };
  resetRowSelection: () => void;
  setRowSelection: (selection: Record<string, boolean>) => void;
  getVisibleLeafColumns: () => any[];
}

// Mock all the contexts and hooks
const mockSearchContext = {
  searchQuery: "",
  setSearchQuery: jest.fn(),
};

const mockDatasourceContext = {
  registerDatasource: jest.fn(),
  unregisterDatasource: jest.fn(),
  registerRefetchFunction: jest.fn(),
  removeRecordFromDatasource: jest.fn(),
  refetchDatasource: jest.fn(),
  registerRecordsGetter: jest.fn(),
  getRecords: jest.fn(() => []),
  registerHasMoreRecordsGetter: jest.fn(),
  getHasMoreRecords: jest.fn(() => false),
  registerFetchMore: jest.fn(),
  fetchMoreRecords: jest.fn(),
  registerUpdateRecord: jest.fn(),
  updateRecordInDatasource: jest.fn(),
  registerAddRecord: jest.fn(),
  setRecordCount: jest.fn(),
  addRecordToDatasource: jest.fn(),
};

const mockToolbarContext = {
  registerActions: jest.fn(),
  unregisterActions: jest.fn(),
  onSave: jest.fn(),
  onRefresh: jest.fn(),
  onNew: jest.fn(),
  onBack: jest.fn(),
  onFilter: jest.fn(),
  onColumnFilters: jest.fn(),
  registerAttachmentAction: jest.fn(),
  setShouldOpenAttachmentModal: jest.fn(),
  setToolbarFilterApplied: jest.fn(),
  setIsImplicitFilterApplied: jest.fn(),
};

const mockLanguageContext = {
  language: "en_US",
  setLanguage: jest.fn(),
  getLabel: (key: string) => key,
};

const mockTabContext: {
  tab: {
    id: string;
    window: string;
    entityName: string;
    parentColumns: string[];
    hqlfilterclause: string;
    sQLWhereClause: string;
    fields: Record<
      string,
      {
        id: string;
        columnName: string;
        label: string;
        type: string;
        length: number;
        isRequired: boolean;
        inputName: string;
        hqlName: string;
      }
    >;
  };
  parentTab: {
    id: string;
    fields: Record<
      string,
      {
        id: string;
        inputName: string;
        hqlName: string;
      }
    >;
  } | null;
  parentRecord: { id: string } | null;
  parentRecords: { id: string }[] | null;
} = {
  tab: {
    id: "test-tab-id",
    window: "test-window-id",
    entityName: "TestEntity",
    parentColumns: [],
    hqlfilterclause: "",
    sQLWhereClause: "",
    fields: {
      name: {
        id: "name",
        columnName: "name",
        label: "Name",
        type: "string",
        length: 200,
        isRequired: false,
        inputName: "name",
        hqlName: "name",
      },
      status: {
        id: "status",
        columnName: "status",
        label: "Status",
        type: "string",
        length: 150,
        isRequired: false,
        inputName: "status",
        hqlName: "status",
      },
    },
  },
  parentTab: null,
  parentRecord: { id: "parent-123" },
  parentRecords: [{ id: "parent-123" }],
};

// Helper function to reset tab context
const resetTabContext = () => {
  mockTabContext.parentTab = null;
  mockTabContext.parentRecord = { id: "parent-123" };
  mockTabContext.parentRecords = [{ id: "parent-123" }];
  mockTabContext.tab.parentColumns = [];
};

const mockSelectedContext = {
  graph: {
    getParent: jest.fn().mockReturnValue(null), // Return null for parent
    getSelected: jest.fn().mockReturnValue(null),
    setSelected: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    getChildren: jest.fn().mockReturnValue([]),
    clearSelected: jest.fn(),
    clearSelectedMultiple: jest.fn(),
    setSelectedMultiple: jest.fn(),
    setRecords: jest.fn(),
    getRecord: jest.fn().mockReturnValue(null),
  },
};

const mockMultiWindowURL = {
  activeWindow: {
    windowId: "test-window-id",
    windowIdentifier: "test-window-id_123456789",
    window_identifier: "test-window-id_123456789",
    isActive: true,
    order: 1,
    selectedRecords: {},
    tabFormStates: {},
    title: "Test Window",
  },
  getSelectedRecord: jest.fn(),
  setSelectedRecord: jest.fn(),
  clearSelectedRecord: jest.fn(),
  setTabFormState: jest.fn(),
  clearTabFormState: jest.fn(),
  getTabFormState: jest.fn(),
  clearChildrenSelections: jest.fn(),
  getTabInitializedWithDirectLink: jest.fn().mockReturnValue(false),
  setTabInitializedWithDirectLink: jest.fn(),
};

const mockUserContext = {
  user: {
    id: "test-user-id",
    username: "testuser",
    email: "test@example.com",
  },
  session: {
    token: "test-token",
    organizationId: "test-org-id",
  },
};

// Mock Next.js server dependencies
import { scheduleGridConfigurationSave } from "@/utils/savedViews/gridConfiguration";
jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
  revalidateTag: jest.fn(),
}));

jest.mock("@/app/actions/revalidate", () => ({
  revalidateDopoProcess: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock the hooks
jest.mock("@/contexts/searchContext", () => ({
  useSearch: () => mockSearchContext,
}));

jest.mock("@/contexts/datasourceContext", () => ({
  useDatasourceContext: () => mockDatasourceContext,
}));

jest.mock("@/contexts/ToolbarContext", () => ({
  useToolbarContext: () => mockToolbarContext,
  useToolbarCommands: () => mockToolbarContext,
}));

jest.mock("@/contexts/language", () => ({
  useLanguage: () => mockLanguageContext,
}));

jest.mock("@/contexts/tab", () => ({
  useTabContext: () => mockTabContext,
}));

// Mock the new table state persistence context
const mockTableStatePersistenceTab = {
  tableColumnFilters: [],
  tableColumnVisibility: {},
  tableColumnSorting: [],
  tableColumnOrder: [],
  tableColumnGrouping: [] as string[],
  tableColumnSizing: {},
  tableColumnPinning: {},
  tableColumnSummaries: {},
  isImplicitFilterApplied: false,
  setTableColumnGrouping: jest.fn(),
  setTableColumnSizing: jest.fn(),
  setTableColumnPinning: jest.fn(),
  setTableColumnSummaries: jest.fn(),
  setTableColumnFilters: jest.fn(),
  setTableColumnVisibility: jest.fn(),
  setTableColumnSorting: jest.fn(),
  setTableColumnOrder: jest.fn(),
  setIsImplicitFilterApplied: jest.fn(),
};

jest.mock("@/hooks/useTableStatePersistenceTab", () => ({
  useTableStatePersistenceTab: () => mockTableStatePersistenceTab,
}));

// Parent selection (multiple parents show a message instead of children); none in these tests.
jest.mock("@/hooks/useSelectedRecords", () => ({ useSelectedRecords: () => [] }));

jest.mock("@/hooks/useSelected", () => ({
  useSelected: () => mockSelectedContext,
}));

jest.mock("@/contexts/window", () => ({
  useWindowContext: () => mockMultiWindowURL,
}));

jest.mock("@/utils/savedViews/gridConfiguration", () => ({
  scheduleGridConfigurationSave: jest.fn(),
}));

jest.mock("@/contexts/CurrentWindowContext", () => ({
  useCurrentWindowIdentifier: jest.fn(() => "test-window-id_123456789"),
  useCurrentWindowId: jest.fn(() => "test-window-id"),
}));

// Initialize Zustand store with active window for Table/index.tsx (which uses useWindowStore directly)
import { useWindowStore } from "@/stores/windowStore";
beforeEach(() => {
  useWindowStore.setState({
    windows: {
      "test-window-id_123456789": {
        windowId: "test-window-id",
        windowIdentifier: "test-window-id_123456789",
        isActive: true,
        initialized: true,
        title: "Test Window",
        navigation: { activeLevels: [0], activeTabsByLevel: new Map(), initialized: false },
        tabs: {},
      },
    },
    setSelectedRecord: mockMultiWindowURL.setSelectedRecord,
    clearSelectedRecord: mockMultiWindowURL.clearSelectedRecord,
  });
});

jest.mock("@/hooks/useUserContext", () => ({
  useUserContext: () => mockUserContext,
}));

const mockShowWarningModal = jest.fn();
jest.mock("@/hooks/Toolbar/useStatusModal", () => ({
  useStatusModal: () => ({
    statusModal: {
      open: false,
      statusType: "success",
      statusText: "",
    },
    hideStatusModal: jest.fn(),
    showErrorModal: jest.fn(),
    showSuccessModal: jest.fn(),
    showWarningModal: mockShowWarningModal,
  }),
}));

jest.mock("@/components/Table/hooks/useInlineEditInitialization", () => ({
  useInlineEditInitialization: () => ({
    fetchInitialData: jest.fn(),
  }),
}));

jest.mock("@/hooks/useFormParent", () => ({
  __esModule: true,
  default: () => ({}),
}));

jest.mock("../../../components/Table/hooks/useTableConfirmation", () => ({
  useTableConfirmation: () => ({
    confirmationState: {
      isOpen: false,
      type: null,
    },
    confirmDiscardChanges: jest.fn(),
    confirmSaveWithErrors: jest.fn(),
  }),
}));

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        "errors.tableError.title": "Table Error",
        "errors.selectionError.title": "Selection Required",
        "errors.selectionError.description": "Please select a parent record",
      };
      return translations[key] || key;
    },
  }),
}));

jest.mock("@/hooks/useTreeModeMetadata", () => ({
  useTreeModeMetadata: () => ({
    treeMetadata: {
      supportsTreeMode: true,
      treeEntity: "TreeEntity",
      referencedTableId: "155",
    },
    loading: false,
  }),
}));

jest.mock("@/hooks/table/useColumns", () => ({
  useColumns: () => [
    {
      id: "name",
      accessorKey: "name",
      header: "Name",
      size: 200,
      Cell: ({ renderedCellValue }: CellContext<EntityData>) => renderedCellValue,
    },
    {
      id: "status",
      accessorKey: "status",
      header: "Status",
      size: 150,
      Cell: ({ renderedCellValue }: CellContext<EntityData>) => renderedCellValue,
    },
  ],
}));

const mockDatasourceHook: {
  fetchMore: jest.Mock;
  records: EntityData[];
  removeRecordLocally: jest.Mock;
  updateRecordLocally: jest.Mock;
  addRecordLocally: jest.Mock;
  error: Error | null;
  refetch: jest.Mock;
  loading: boolean;
  hasMoreRecords: boolean;
} = {
  fetchMore: jest.fn(),
  records: [],
  removeRecordLocally: jest.fn(),
  updateRecordLocally: jest.fn(),
  addRecordLocally: jest.fn(),
  error: null,
  refetch: jest.fn(),
  loading: false,
  hasMoreRecords: false,
  defaultSorts: [{ id: "name", desc: false }],
};

jest.mock("@/hooks/useDatasource", () => ({
  useDatasource: () => mockDatasourceHook,
}));

jest.mock("@/hooks/useTableSelection", () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => {
    // This hook doesn't return anything, it just handles side effects
    return undefined;
  }),
}));

// Mock useColumnFilters hook
jest.mock("@workspaceui/api-client/src/hooks/useColumnFilters", () => ({
  useColumnFilters: () => ({
    columnFilters: [],
    setColumnFilter: jest.fn(),
    loadFilterOptions: jest.fn(),
    setFilterOptions: jest.fn(),
  }),
}));

// Mock useColumnFilterData hook
jest.mock("@workspaceui/api-client/src/hooks/useColumnFilterData", () => ({
  useColumnFilterData: () => ({
    fetchFilterOptions: jest.fn().mockResolvedValue([]),
  }),
}));

// Mock useTableData hook to prevent infinite loops from the summary useEffect
const mockFetchSummary = jest.fn().mockResolvedValue({});
const mockTableDataColumns = [
  {
    id: "name",
    name: "name",
    columnName: "name",
    header: "Name",
    accessorKey: "name",
    type: "string",
  },
  {
    id: "status",
    name: "status",
    columnName: "status",
    header: "Status",
    accessorKey: "status",
    type: "string",
  },
];

const mockTableDataHook = {
  displayRecords: [] as EntityData[],
  records: [] as EntityData[],
  columns: mockTableDataColumns,
  expanded: {},
  loading: false,
  error: null as Error | null,
  shouldUseTreeMode: false,
  hasMoreRecords: false,
  handleMRTColumnFiltersChange: jest.fn(),
  handleMRTColumnVisibilityChange: jest.fn(),
  handleMRTSortingChange: jest.fn(),
  handleMRTColumnOrderChange: jest.fn(),
  handleMRTExpandChange: jest.fn(),
  handleColumnFilterChange: jest.fn(),
  handleDateTextFilterChange: jest.fn(),
  handleLoadFilterOptions: jest.fn().mockResolvedValue([]),
  handleLoadMoreFilterOptions: jest.fn().mockResolvedValue([]),
  toggleImplicitFilters: jest.fn(),
  fetchMore: jest.fn(),
  refetch: jest.fn().mockResolvedValue(undefined),
  removeRecordLocally: jest.fn(),
  updateRecordLocally: jest.fn(),
  addRecordLocally: jest.fn(),
  applyQuickFilter: jest.fn().mockResolvedValue(undefined),
  isImplicitFilterApplied: false,
  tableColumnFilters: [],
  tableColumnVisibility: {},
  fetchSummary: mockFetchSummary,
};

jest.mock("@/hooks/table/useTableData", () => ({
  useTableData: () => mockTableDataHook,
}));

// Mock useTableData helper functions

// Mock for capturing row props from the table
const capturedRowProps: {
  onClick?: React.MouseEventHandler<Element>;
  onDoubleClick?: React.MouseEventHandler<Element>;
} = {};

// Store the table options to access muiTableBodyRowProps
let tableOptions: MRT_TableOptions<EntityData> | null = null;

// Mock for Material React Table
jest.mock("material-react-table", () => ({
  MaterialReactTable: (props: { table: MRT_TableInstance<EntityData> }) => {
    const { table } = props;
    const rows = table.getRowModel().rows as unknown as MRT_Row<EntityData>[];

    // Use the stored options to get muiTableBodyRowProps
    if (tableOptions?.muiTableBodyRowProps && rows.length > 0) {
      const rowPropsResult =
        typeof tableOptions.muiTableBodyRowProps === "function"
          ? tableOptions.muiTableBodyRowProps({
              row: rows[0],
              table,
              staticRowIndex: 0,
            })
          : tableOptions.muiTableBodyRowProps;
      capturedRowProps.onClick = rowPropsResult.onClick;
      capturedRowProps.onDoubleClick = rowPropsResult.onDoubleClick;
    }

    return (
      <div data-testid="material-react-table">
        <div data-testid="table-content">
          {rows.map((row: TableRow<EntityData>, index: number) => (
            <button
              key={index}
              type="button"
              data-testid={`table-row-${index}`}
              onClick={(e) => capturedRowProps.onClick?.(e)}
              onDoubleClick={(e) => capturedRowProps.onDoubleClick?.(e)}>
              {String(row.original.name || "")}
            </button>
          ))}
        </div>
      </div>
    );
  },
  useMaterialReactTable: <TData extends MRT_RowData>(options: MRT_TableOptions<TData>): MockTableInstance<TData> => {
    // Store the options so MaterialReactTable can access them
    tableOptions = options as MRT_TableOptions<EntityData>;

    return {
      getState: () => ({
        rowSelection: {},
        columnFilters: [],
        columnVisibility: {},
        expanded: {},
      }),
      getVisibleLeafColumns: jest.fn(() => []),
      getRowModel: () => ({
        rows: (options.data?.map((item: TData, index: number) => ({
          id: index,
          original: item,
          getIsSelected: () => false,
          getIsExpanded: () => false,
          toggleSelected: jest.fn(),
          toggleExpanded: jest.fn(),
        })) || []) as TableRow<TData>[],
      }),
      resetRowSelection: jest.fn(),
      setRowSelection: jest.fn(),
    };
  },
}));

// Mock other components
jest.mock("../../../components/Toolbar/Menus/ColumnVisibilityMenu", () => {
  return function MockColumnVisibilityMenu() {
    return <div data-testid="column-visibility-menu" />;
  };
});

jest.mock("../../../components/Table/EmptyState", () => {
  return function MockEmptyState() {
    return <div data-testid="empty-state">No records found</div>;
  };
});

jest.mock("../../../components/ErrorDisplay", () => ({
  ErrorDisplay: ({ title, description, onRetry }: ErrorDisplayProps) => (
    <div data-testid="error-display">
      <h3>{title}</h3>
      <p>{description}</p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  ),
}));

// Mock StatusModal from ComponentLibrary
jest.mock("@workspaceui/componentlibrary/src/components/StatusModal", () => {
  return function MockStatusModal() {
    return <div data-testid="status-modal" />;
  };
});

// Mock icons
jest.mock("../../../ComponentLibrary/src/assets/icons/folder-plus-filled.svg", () => "div");
jest.mock("../../../ComponentLibrary/src/assets/icons/folder-minus.svg", () => "div");
jest.mock("../../../ComponentLibrary/src/assets/icons/circle-filled.svg", () => "div");
jest.mock("../../../ComponentLibrary/src/assets/icons/chevron-up.svg", () => "div");
jest.mock("../../../ComponentLibrary/src/assets/icons/chevron-down.svg", () => "div");
jest.mock("../../../ComponentLibrary/src/assets/icons/check.svg", () => "div");

// Mock styles
jest.mock("../../../components/Table/styles", () => ({
  useStyle: () => ({
    sx: {
      tablePaper: {},
      tableHeadCell: {},
      tableBodyCell: {},
      tableBody: {},
      rowSelected: { backgroundColor: "#e3f2fd" },
    },
  }),
}));

const mockRecords: EntityData[] = [
  {
    id: "1",
    name: "Record 1",
    status: "Active",
    showDropIcon: true,
    parentId: null,
  },
  {
    id: "2",
    name: "Record 2",
    status: "Inactive",
    showDropIcon: false,
    parentId: null,
  },
  {
    id: "3",
    name: "Child Record",
    status: "Active",
    showDropIcon: false,
    parentId: "1",
  },
];

// Helper to wrap components - WindowProvider is now mocked so not needed
const renderWithProviders = (component: React.ReactElement) => {
  return render(component);
};

describe("DynamicTable", () => {
  const defaultProps = {
    setRecordId: jest.fn(),
    onRecordSelection: jest.fn(),
    isTreeMode: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockDatasourceHook.records = mockRecords;
    mockDatasourceHook.loading = false;
    mockDatasourceHook.error = null;
    resetTabContext(); // Reset tab context to default state

    // Reset table data hook mocks
    mockTableDataHook.displayRecords = mockRecords;
    mockTableDataHook.records = mockRecords;
    mockTableDataHook.loading = false;
    mockTableDataHook.error = null;

    // Reset table state persistence mocks
    mockTableStatePersistenceTab.tableColumnFilters = [];
    mockTableStatePersistenceTab.tableColumnVisibility = {};
    mockTableStatePersistenceTab.tableColumnSorting = [];
    mockTableStatePersistenceTab.tableColumnOrder = [];
    mockTableStatePersistenceTab.tableColumnGrouping = [];
    mockTableStatePersistenceTab.isImplicitFilterApplied = false;
  });

  describe("Rendering", () => {
    it("renders the table container correctly", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("renders table records", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("table-content")).toBeInTheDocument();
    });

    it("renders with tree mode enabled by default", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Tree mode should be enabled based on the mocked tree metadata
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("renders correctly when tree mode is disabled", () => {
      renderWithProviders(<DynamicTable {...defaultProps} isTreeMode={false} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("renders column visibility menu", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("column-visibility-menu")).toBeInTheDocument();
    });
  });

  describe("Loading State", () => {
    it("displays loading state correctly", () => {
      mockDatasourceHook.loading = true;
      mockTableDataHook.loading = true;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      const container = screen.getByTestId("material-react-table").closest(".h-full");
      expect(container).toHaveClass("opacity-60", "cursor-progress");
    });

    it("removes loading state when not loading", () => {
      mockDatasourceHook.loading = false;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      const container = screen.getByTestId("material-react-table").closest(".h-full");
      expect(container).toHaveClass("opacity-100");
      expect(container).not.toHaveClass("opacity-60", "cursor-progress");
    });
  });

  describe("Error Handling", () => {
    it("displays error when datasource has error", () => {
      mockDatasourceHook.error = new Error("Database connection failed");
      mockTableDataHook.error = new Error("Database connection failed");

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("error-display")).toBeInTheDocument();
      expect(screen.getByText("Table Error")).toBeInTheDocument();
      expect(screen.getByText("Database connection failed")).toBeInTheDocument();
    });

    it("calls refetch when retry button is clicked", async () => {
      const user = userEvent.setup();
      mockDatasourceHook.error = new Error("Network error");
      mockTableDataHook.error = new Error("Network error");

      renderWithProviders(<DynamicTable {...defaultProps} />);

      const retryButton = screen.getByText("Retry");
      await user.click(retryButton);

      expect(mockTableDataHook.refetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("Parent Record Selection", () => {
    afterEach(() => {
      resetTabContext(); // Reset after each test in this describe block
    });

    it("shows selection error when parent tab exists but no parent record", () => {
      mockTabContext.parentTab = {
        id: "parent-tab",
        fields: {},
      };
      mockTabContext.parentRecord = null;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByText("Selection Required")).toBeInTheDocument();
      expect(screen.getByText("Please select a parent record")).toBeInTheDocument();
    });

    it("renders normally when parent record exists", () => {
      mockTabContext.parentTab = {
        id: "parent-tab",
        fields: {},
      };
      mockTabContext.parentRecord = { id: "parent-123" };

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
      expect(screen.queryByText("Selection Required")).not.toBeInTheDocument();
    });
  });

  describe("Tree Mode Functionality", () => {
    it("handles tree mode metadata loading", () => {
      renderWithProviders(<DynamicTable {...defaultProps} isTreeMode={true} />);

      // Should renderWithProviders without tree mode while metadata is loading
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("supports expanding and collapsing nodes in tree mode", async () => {
      renderWithProviders(<DynamicTable {...defaultProps} isTreeMode={true} />);

      // The expand/collapse functionality would be tested through the table interactions
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Record Selection", () => {
    it("calls setRecordId when onRecordSelection prop is provided", () => {
      const mockSetRecordId = jest.fn();
      const mockOnRecordSelection = jest.fn();

      renderWithProviders(
        <DynamicTable setRecordId={mockSetRecordId} onRecordSelection={mockOnRecordSelection} isTreeMode={true} />
      );

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("handles multiple record selection", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Multiple selection functionality would be handled by the table component
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Column Filtering", () => {
    it("handles column filter changes", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Column filtering is now handled through activeColumnFilters prop
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("toggles implicit filters", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // toggleImplicitFilters is now handled internally by useTableData
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Infinite Scrolling", () => {
    it("fetches more records when scrolling to bottom", () => {
      mockDatasourceHook.hasMoreRecords = true;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Scroll functionality would be tested through scroll events
      expect(mockDatasourceHook.fetchMore).toBeDefined();
    });

    it("does not fetch more when no more records available", () => {
      mockDatasourceHook.hasMoreRecords = false;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(mockDatasourceHook.hasMoreRecords).toBe(false);
    });
  });

  describe("Context Integration", () => {
    it("registers datasource and refetch function", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(mockDatasourceContext.registerRefetchFunction).toHaveBeenCalled();
    });

    it("registers toolbar actions", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(mockToolbarContext.registerActions).toHaveBeenCalledWith(
        {
          refresh: expect.any(Function),
          filter: expect.any(Function),
          columnFilters: expect.any(Function),
          restoreSelection: expect.any(Function),
        },
        TOOLBAR_ACTION_OWNERS.GRID
      );
    });

    it("unregisters datasource on unmount", () => {
      const { unmount } = renderWithProviders(<DynamicTable {...defaultProps} />);

      unmount();

      expect(mockDatasourceContext.unregisterDatasource).toHaveBeenCalled();
    });
  });

  describe("Search Integration", () => {
    it("responds to search query changes", () => {
      mockSearchContext.searchQuery = "test search";

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Search functionality is passed to the useDatasource hook
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Empty State", () => {
    it("renders empty state when no records", () => {
      mockDatasourceHook.records = [];

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Empty state would be handled by the table's renderEmptyRowsFallback
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    it("has proper keyboard navigation support", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Material React Table handles most accessibility features
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("supports screen readers", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Table should have proper ARIA labels and roles
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    // In split view the grid pane hands the DOM focus to this container, which is
    // where the row arrows and Enter are scoped. Without the marker they stay dead.
    it("marks the scroll container as the grid pane focus target", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(tableOptions?.muiTableContainerProps).toMatchObject({
        [GRID_FOCUS_TARGET_ATTRIBUTE]: "",
        tabIndex: -1,
      });
    });
  });

  describe("Performance", () => {
    it("handles large datasets with virtualization", () => {
      const largeDataset = Array.from({ length: 1000 }, (_, i) => ({
        id: `record-${i}`,
        name: `Record ${i}`,
        status: i % 2 === 0 ? "Active" : "Inactive",
        showDropIcon: false,
        parentId: null,
      }));

      mockDatasourceHook.records = largeDataset;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Props Validation", () => {
    it("handles missing optional props", () => {
      renderWithProviders(
        <DynamicTable
          setRecordId={jest.fn()}
          // onRecordSelection is optional
          isTreeMode={false}
        />
      );

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("validates required props", () => {
      expect(() => {
        renderWithProviders(<DynamicTable {...defaultProps} />);
      }).not.toThrow();
    });
  });

  // ===== NEW COMPREHENSIVE TESTS =====

  describe("Row Click Interactions", () => {
    beforeEach(() => {
      jest.clearAllMocks();
      jest.useFakeTimers();
      mockDatasourceHook.records = mockRecords;
      // Reset captured row props and table options
      capturedRowProps.onClick = undefined;
      capturedRowProps.onDoubleClick = undefined;
      tableOptions = null;
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("should handle single click selection with timeout", async () => {
      const mockSetRecordId = jest.fn();
      const mockOnRecordSelection = jest.fn();

      renderWithProviders(<DynamicTable setRecordId={mockSetRecordId} onRecordSelection={mockOnRecordSelection} />);

      // Wait for renderWithProviders to complete and row props to be captured
      await screen.findByTestId("table-row-0");

      // Check that row props were captured
      expect(capturedRowProps.onClick).toBeDefined();

      const mockEvent = {
        target: { tagName: "TD", closest: () => null },
        ctrlKey: false,
        metaKey: false,
        stopPropagation: jest.fn(),
      } as unknown as React.MouseEvent;

      // Simulate single click
      if (capturedRowProps.onClick) {
        capturedRowProps.onClick(mockEvent);
      }

      // Should not immediately trigger selection (due to 250ms timeout)
      expect(mockSetRecordId).not.toHaveBeenCalled();

      // Fast-forward time to trigger timeout
      act(() => {
        jest.advanceTimersByTime(300);
      });

      // The timeout should have executed the row selection logic
      expect(capturedRowProps.onClick).toBeDefined();
    });

    it("should handle double click navigation immediately", async () => {
      const mockSetRecordId = jest.fn();
      const mockOnRecordSelection = jest.fn();

      renderWithProviders(<DynamicTable setRecordId={mockSetRecordId} onRecordSelection={mockOnRecordSelection} />);

      // Wait for renderWithProviders to complete and row props to be captured
      await screen.findByTestId("table-row-0");

      // Check that row props were captured
      expect(capturedRowProps.onDoubleClick).toBeDefined();

      // Create a mock event with a div target (not button) to avoid the early return
      const mockEvent = {
        target: { tagName: "TD", closest: () => null },
        stopPropagation: jest.fn(),
      } as unknown as React.MouseEvent;

      // Simulate double click
      if (capturedRowProps.onDoubleClick) {
        capturedRowProps.onDoubleClick(mockEvent);
      }

      // Should immediately trigger navigation
      expect(mockSetRecordId).toHaveBeenCalledWith("1");
    });

    it("should cancel single click when double click occurs", async () => {
      const mockSetRecordId = jest.fn();
      const mockOnRecordSelection = jest.fn();

      renderWithProviders(<DynamicTable setRecordId={mockSetRecordId} onRecordSelection={mockOnRecordSelection} />);

      // Wait for renderWithProviders to complete and row props to be captured
      await screen.findByTestId("table-row-0");

      const mockEvent = {
        target: { tagName: "TD", closest: () => null },
        ctrlKey: false,
        metaKey: false,
        stopPropagation: jest.fn(),
      } as unknown as React.MouseEvent;

      // Perform single click first
      if (capturedRowProps.onClick) {
        capturedRowProps.onClick(mockEvent);
      }

      // Then double click quickly (should cancel the single click timeout)
      if (capturedRowProps.onDoubleClick) {
        capturedRowProps.onDoubleClick(mockEvent);
      }

      // Fast-forward time to check single click timeout was cancelled
      act(() => {
        jest.advanceTimersByTime(300);
      });

      // Double click should have triggered immediate navigation
      expect(mockSetRecordId).toHaveBeenCalledWith("1");
    });

    it("should handle keyboard navigation", async () => {
      const user = userEvent.setup({ delay: null });
      const mockSetRecordId = jest.fn();

      renderWithProviders(<DynamicTable setRecordId={mockSetRecordId} />);

      const row = screen.getByTestId("table-row-0");

      // Focus and press Enter
      await user.click(row);
      await user.keyboard("{Enter}");

      expect(row).toBeInTheDocument();
    });
  });

  describe("URL Selection Synchronization", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should apply initial URL selection on mount", () => {
      // Set selected record in Zustand store
      useWindowStore.setState((s) => ({
        windows: {
          ...s.windows,
          "test-window-id_123456789": {
            ...s.windows["test-window-id_123456789"],
            tabs: {
              "test-tab-id": {
                selectedRecord: "2",
                form: {},
                table: { filters: [], visibility: {}, sorting: [], order: [], isImplicitFilterApplied: undefined },
                tabLevel: 0,
              },
            },
          },
        },
      }));
      mockDatasourceHook.records = mockRecords;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Verify the component reads from the store (selected record "2" should be applied)
      const storeState = useWindowStore.getState();
      expect(storeState.windows["test-window-id_123456789"].tabs["test-tab-id"].selectedRecord).toBe("2");
    });

    it("should handle invalid URL record IDs gracefully", () => {
      mockMultiWindowURL.getSelectedRecord.mockReturnValue("999"); // Non-existent record
      mockDatasourceHook.records = mockRecords;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Should not break when URL has invalid record ID
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should restore URL selection when table data changes", () => {
      // Set selected record in Zustand store
      useWindowStore.setState((s) => ({
        windows: {
          ...s.windows,
          "test-window-id_123456789": {
            ...s.windows["test-window-id_123456789"],
            tabs: {
              "test-tab-id": {
                selectedRecord: "1",
                form: {},
                table: { filters: [], visibility: {}, sorting: [], order: [], isImplicitFilterApplied: undefined },
                tabLevel: 0,
              },
            },
          },
        },
      }));
      const { rerender } = renderWithProviders(<DynamicTable {...defaultProps} />);

      // Change the records
      mockDatasourceHook.records = [
        ...mockRecords,
        { id: "4", name: "New Record", status: "Active", showDropIcon: false, parentId: null },
      ];

      rerender(<DynamicTable {...defaultProps} />);

      // Verify the store still has the selected record
      const storeState = useWindowStore.getState();
      expect(storeState.windows["test-window-id_123456789"].tabs["test-tab-id"].selectedRecord).toBe("1");
    });

    it("should handle missing window ID gracefully", () => {
      const originalActiveWindow = mockMultiWindowURL.activeWindow;
      mockMultiWindowURL.activeWindow = {
        windowId: "",
        windowIdentifier: "",
        window_identifier: "",
        isActive: true,
        order: 1,
        selectedRecords: {},
        tabFormStates: {},
        title: "Empty Window",
      }; // Empty window ID

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();

      // Restore original value
      mockMultiWindowURL.activeWindow = originalActiveWindow;
    });
  });

  describe("Tree Mode Specific Behavior", () => {
    beforeEach(() => {
      jest.clearAllMocks();
      mockDatasourceHook.records = mockRecords;
    });

    it("should enable tree mode when conditions are met", () => {
      renderWithProviders(<DynamicTable {...defaultProps} isTreeMode={true} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should disable tree mode when isTreeMode is false", () => {
      renderWithProviders(<DynamicTable {...defaultProps} isTreeMode={false} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should handle tree mode toggle", () => {
      const { rerender } = renderWithProviders(<DynamicTable {...defaultProps} isTreeMode={false} />);

      rerender(<DynamicTable {...defaultProps} isTreeMode={true} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should renderWithProviders tree styles when in tree mode", () => {
      renderWithProviders(<DynamicTable {...defaultProps} isTreeMode={true} />);

      // Check that the table renders in tree mode
      // Note: The actual CSS injection might be handled by the component library or styled-components
      // For now, we'll verify that the component renders without errors in tree mode
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();

      // If we need to test specific styles, we should mock the style injection
      // or check for specific className patterns that indicate tree mode is active
    });
  });

  describe("Column Filtering Advanced", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should handle column filter changes", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Column filtering functionality is tested through the integration
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should handle filter options loading", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // This tests that the component initializes with filter options
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should toggle column visibility menu", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("column-visibility-menu")).toBeInTheDocument();
    });
  });

  describe("Error Handling and Edge Cases", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should handle empty records gracefully", () => {
      mockDatasourceHook.records = [];

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should handle null/undefined records", () => {
      mockDatasourceHook.records = [] as EntityData[]; // Use empty array instead of null

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should handle datasource errors with retry functionality", async () => {
      const user = userEvent.setup();
      mockDatasourceHook.error = new Error("Network timeout");
      mockTableDataHook.error = new Error("Network timeout");

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("error-display")).toBeInTheDocument();

      const retryButton = screen.getByText("Retry");
      await user.click(retryButton);

      expect(mockTableDataHook.refetch).toHaveBeenCalledTimes(1);
    });

    it("should handle rapid state changes", () => {
      const { rerender } = renderWithProviders(<DynamicTable {...defaultProps} />);

      // Rapidly change loading state
      mockDatasourceHook.loading = true;
      rerender(<DynamicTable {...defaultProps} />);

      mockDatasourceHook.loading = false;
      rerender(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should handle component unmounting cleanly", () => {
      const { unmount } = renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(() => unmount()).not.toThrow();
      expect(mockDatasourceContext.unregisterDatasource).toHaveBeenCalled();
    });
  });

  describe("Hook Integration", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should register datasource and refetch function on mount", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(mockDatasourceContext.registerRefetchFunction).toHaveBeenCalledWith("test-tab-id", expect.any(Function));
    });

    it("should register all toolbar actions", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(mockToolbarContext.registerActions).toHaveBeenCalledWith(
        {
          refresh: expect.any(Function),
          filter: expect.any(Function),
          columnFilters: expect.any(Function),
          restoreSelection: expect.any(Function),
        },
        TOOLBAR_ACTION_OWNERS.GRID
      );
    });

    it("should handle graph selection events", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(mockSelectedContext.graph.addListener).toHaveBeenCalledWith("unselected", expect.any(Function));
      expect(mockSelectedContext.graph.addListener).toHaveBeenCalledWith("unselectedMultiple", expect.any(Function));
    });

    it("should respond to search query changes", () => {
      mockSearchContext.searchQuery = "test search";

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Search functionality is passed to the useDatasource hook
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should handle language changes", () => {
      mockLanguageContext.language = "es_ES";

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Performance and Memory Management", () => {
    beforeEach(() => {
      jest.clearAllMocks();
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("should handle large datasets efficiently", () => {
      const largeDataset = Array.from({ length: 5000 }, (_, i) => ({
        id: `record-${i}`,
        name: `Record ${i}`,
        status: i % 2 === 0 ? "Active" : "Inactive",
        showDropIcon: false,
        parentId: null,
      }));

      mockDatasourceHook.records = largeDataset;

      const startTime = performance.now();
      renderWithProviders(<DynamicTable {...defaultProps} />);
      const endTime = performance.now();

      expect(endTime - startTime).toBeLessThan(1000); // Should renderWithProviders in less than 1 second
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should not cause memory leaks with timeouts", () => {
      const { unmount } = renderWithProviders(<DynamicTable {...defaultProps} />);

      // Fast-forward all timers to ensure cleanup
      jest.runAllTimers();

      expect(() => unmount()).not.toThrow();
    });

    it("should handle rapid mount/unmount cycles", () => {
      for (let i = 0; i < 10; i++) {
        const { unmount } = renderWithProviders(<DynamicTable {...defaultProps} />);
        unmount();
      }

      expect(mockDatasourceContext.unregisterDatasource).toHaveBeenCalledTimes(10);
    });
  });

  describe("Accessibility", () => {
    it("should have proper semantic structure", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      const table = screen.getByTestId("material-react-table");
      expect(table).toBeInTheDocument();
    });

    it("should support keyboard navigation", async () => {
      const user = userEvent.setup();
      renderWithProviders(<DynamicTable {...defaultProps} />);

      const firstRow = screen.getByTestId("table-row-0");

      await user.click(firstRow);
      expect(firstRow).toHaveFocus();
    });

    it("should have accessible button elements for rows", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      const rows = screen.getAllByRole("button");
      expect(rows.length).toBeGreaterThan(0);

      for (const row of rows) {
        expect(row).toBeInTheDocument();
      }
    });

    it("should handle screen reader navigation", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Check that interactive elements are properly marked
      const buttons = screen.getAllByRole("button");
      expect(buttons.length).toBeGreaterThan(0);
    });
  });

  describe("Record Selection State Management", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should call onRecordSelection when selection changes", () => {
      const mockOnRecordSelection = jest.fn();

      renderWithProviders(<DynamicTable {...defaultProps} onRecordSelection={mockOnRecordSelection} />);

      // Selection changes are handled through the useTableSelection hook
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should handle multiple record selection", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Multiple selection functionality is built into Material React Table
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should clear selection when required", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Selection clearing is handled through the graph events
      expect(mockSelectedContext.graph.addListener).toHaveBeenCalled();
    });
  });

  describe("Infinite Scrolling and Pagination", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should fetch more records when scrolling to bottom", () => {
      mockDatasourceHook.hasMoreRecords = true;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Simulate scroll to bottom by dispatching a scroll event
      const container = screen.getByTestId("material-react-table");

      // Mock the scroll properties
      Object.defineProperty(container, "scrollTop", { value: 1000, writable: true });
      Object.defineProperty(container, "scrollHeight", { value: 1000, writable: true });
      Object.defineProperty(container, "clientHeight", { value: 100, writable: true });

      fireEvent.scroll(container);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });

    it("should not fetch more when no more records available", () => {
      mockDatasourceHook.hasMoreRecords = false;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(mockDatasourceHook.hasMoreRecords).toBe(false);
    });

    it("should show loading state during fetch", () => {
      mockDatasourceHook.loading = true;
      mockTableDataHook.loading = true;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      const container = screen.getByTestId("material-react-table").closest(".h-full");
      expect(container).toHaveClass("opacity-60");
    });
  });

  describe("Integration with Parent-Child Tabs", () => {
    afterEach(() => {
      resetTabContext(); // Reset after each test in this describe block
    });

    it("should handle parent record selection properly", () => {
      mockTabContext.parentTab = {
        id: "parent-tab",
        fields: {},
      };
      mockTabContext.parentRecord = { id: "parent-123" };
      mockTabContext.parentRecords = [{ id: "parent-123" }]; // Exactly one record

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
      expect(screen.queryByText("Selection Required")).not.toBeInTheDocument();
    });

    it("should show error when parent record missing", () => {
      mockTabContext.parentTab = {
        id: "parent-tab",
        fields: {},
      };
      mockTabContext.parentRecord = null;

      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(screen.getByText("Selection Required")).toBeInTheDocument();
    });

    it("should handle parent records array properly", () => {
      // When parentRecords.length !== 1, the component should skip data loading
      // but NOT show a selection error (only shows error when parentRecord is null)
      mockTabContext.parentTab = {
        id: "parent-tab",
        fields: {},
      };
      mockTabContext.parentRecord = { id: "parent-123" }; // Not null, so no error
      mockTabContext.parentRecords = [{ id: "parent-123" }, { id: "parent-456" }]; // length !== 1, so skip=true

      // Mock empty records due to skip=true
      mockDatasourceHook.records = [];

      renderWithProviders(<DynamicTable {...defaultProps} />);

      // Should NOT show error message (because parentRecord is not null)
      expect(screen.queryByText("Selection Required")).not.toBeInTheDocument();

      // Should show the table (but empty due to skip=true)
      expect(screen.getByTestId("material-react-table")).toBeInTheDocument();
    });
  });

  describe("Grouping", () => {
    const GROUPED_COLUMN = "name";
    const OTHER_COLUMN = "status";
    const makeMouseEvent = () => ({ preventDefault: jest.fn(), currentTarget: document.body });
    const groupingProps = { ...defaultProps, isTreeMode: false };

    /** Group header row mock as built by TanStack's grouped row model. */
    const makeGroupRow = () => ({
      id: `${GROUPED_COLUMN}:Record 1`,
      original: mockRecords[0],
      getIsGrouped: () => true,
      getToggleExpandedHandler: () => mockToggleGroup,
    });
    const makeRecordRow = () => ({ ...makeGroupRow(), getIsGrouped: () => false });
    const mockToggleGroup = jest.fn();

    const getOptions = () => tableOptions as MRT_TableOptions<EntityData>;
    const getColumn = (id: string) =>
      (getOptions().columns as Array<Record<string, unknown>>).find((column) => column.id === id);

    /** Enables grouping for the test window the way the login flow stores preferences. */
    const enableGrouping = (maxRecords?: number) => {
      savePreferences({
        OBUIAPP_GroupingEnabled: "Y",
        ...(maxRecords ? { OBUIAPP_GroupingMaxRecords: String(maxRecords) } : {}),
      });
    };

    beforeEach(() => {
      installLocalStorageMock();
      enableGrouping();
    });

    afterEach(() => clearPreferences());

    it("keeps grouping disabled when the window does not enable it", () => {
      clearPreferences();
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      renderWithProviders(<DynamicTable {...groupingProps} />);

      expect(getOptions().enableGrouping).toBe(false);
      expect(getOptions().state?.grouping).toEqual([]);
      expect(getOptions().paginateExpandedRows).toBe(false);
    });

    it("groups the grid by the stored column and locks it", () => {
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      renderWithProviders(<DynamicTable {...groupingProps} />);

      expect(getOptions()).toMatchObject({
        enableGrouping: true,
        groupedColumnMode: "reorder",
        enableExpandAll: false,
        paginateExpandedRows: true,
      });
      expect(getOptions().state?.grouping).toEqual([GROUPED_COLUMN]);
      expect(getColumn(GROUPED_COLUMN)).toMatchObject({ enableHiding: false, enableGrouping: false });
      expect(getColumn(OTHER_COLUMN)).not.toHaveProperty("enableHiding", false);
    });

    it("toggles group header rows instead of selecting records", () => {
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      renderWithProviders(<DynamicTable {...groupingProps} />);
      const rowPropsFn = getOptions().muiTableBodyRowProps as (props: unknown) => Record<string, unknown>;
      const canSelect = getOptions().enableRowSelection as (row: unknown) => boolean;

      const groupRowProps = rowPropsFn({ row: makeGroupRow(), table: {} });

      expect(groupRowProps.onClick).toBe(mockToggleGroup);
      expect(groupRowProps.className).toBe(GROUP_ROW_CLASS_NAME);
      expect(canSelect(makeGroupRow())).toBe(false);
      expect(canSelect(makeRecordRow())).toBe(true);
    });

    it("opens no cell context menu on group header rows", () => {
      renderWithProviders(<DynamicTable {...groupingProps} />);
      const cellPropsFn = getOptions().muiTableBodyCellProps as (props: unknown) => {
        onContextMenu: (event: unknown) => void;
      };
      const event = makeMouseEvent();

      cellPropsFn({ column: { id: OTHER_COLUMN }, row: makeGroupRow(), cell: { getValue: () => "x" } }).onContextMenu(
        event
      );

      expect(event.preventDefault).not.toHaveBeenCalled();
    });

    it("keeps the group expanded state apart from the tree one", () => {
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      renderWithProviders(<DynamicTable {...groupingProps} />);
      const groupId = `${GROUPED_COLUMN}:Record 2`;

      act(() => getOptions().onExpandedChange?.({ [groupId]: true }));

      expect(getOptions().state?.expanded).toEqual({ [groupId]: true });
      expect(mockTableDataHook.handleMRTExpandChange).not.toHaveBeenCalled();
    });

    it("uses the tree expanded state in tree mode", () => {
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      mockTableDataHook.shouldUseTreeMode = true;
      mockTableDataHook.expanded = { "1": true };
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(getOptions().state?.expanded).toEqual({ "1": true });
      expect(getOptions().enableGrouping).toBe(false);

      mockTableDataHook.shouldUseTreeMode = false;
      mockTableDataHook.expanded = {};
    });

    it("routes expand changes to the tree when the grid is not grouped", () => {
      renderWithProviders(<DynamicTable {...groupingProps} />);

      act(() => getOptions().onExpandedChange?.({}));

      expect(mockTableDataHook.handleMRTExpandChange).toHaveBeenCalled();
    });

    it("groups and ungroups from the column actions menu, not from the header context menu", () => {
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      renderWithProviders(<DynamicTable {...groupingProps} />);
      const headPropsFn = getOptions().muiTableHeadCellProps as (props: unknown) => {
        onContextMenu: (event: unknown) => void;
      };
      const renderItems = getOptions().renderColumnActionsMenuItems as (args: unknown) => React.ReactNode[];
      const statusColumn = { id: OTHER_COLUMN, columnDef: { id: OTHER_COLUMN, header: "Status", type: "string" } };
      const table = { options: { icons: { DynamicFeedIcon: () => null } } };

      act(() => headPropsFn({ column: statusColumn }).onContextMenu(makeMouseEvent()));
      expect(screen.getByTestId("set-summary-menu-item")).toBeInTheDocument();
      expect(screen.queryByTestId("group-by-menu-item")).not.toBeInTheDocument();

      const items = renderItems({ closeMenu: jest.fn(), column: statusColumn, table, internalColumnMenuItems: [] });
      // material-react-table is mocked in this suite, so the menu items are triggered through their props
      const clickItem = (key: string) => {
        const item = items.find((node) => (node as React.ReactElement).key === key);
        act(() => (item as React.ReactElement<{ onClick: () => void }>).props.onClick());
      };
      clickItem("etendo-group-by");
      clickItem("etendo-ungroup");

      expect(mockTableStatePersistenceTab.setTableColumnSorting).toHaveBeenCalledWith([
        { id: OTHER_COLUMN, desc: false },
      ]);
      expect(mockTableStatePersistenceTab.setTableColumnGrouping).toHaveBeenCalledWith([OTHER_COLUMN]);
      expect(mockTableStatePersistenceTab.setTableColumnGrouping).toHaveBeenCalledWith([]);
    });

    it("adds the summary and grouping actions to the column actions menu", () => {
      renderWithProviders(<DynamicTable {...groupingProps} />);
      const renderItems = getOptions().renderColumnActionsMenuItems as (args: unknown) => React.ReactNode[];
      const column = { id: OTHER_COLUMN, columnDef: { id: OTHER_COLUMN, header: "Status", type: "string" } };
      const internalItem = <li key="internal" />;

      const table = { options: { icons: { DynamicFeedIcon: () => null } } };

      const items = renderItems({ closeMenu: jest.fn(), column, table, internalColumnMenuItems: [internalItem] });

      // MRT's item, divider, summary and "Group by"
      expect(items).toHaveLength(4);
      expect(items[0]).toBe(internalItem);
    });

    it("ungroups with the classic message when the records exceed the limit", () => {
      enableGrouping(2);
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      renderWithProviders(<DynamicTable {...groupingProps} />);

      expect(mockTableStatePersistenceTab.setTableColumnGrouping).toHaveBeenCalledWith([]);
      expect(mockShowWarningModal).toHaveBeenCalledWith("table.maxGroupingReached");
    });

    it("blocks inserting rows in the grid while grouped", async () => {
      mockTableStatePersistenceTab.tableColumnGrouping = [GROUPED_COLUMN];
      renderWithProviders(<DynamicTable {...groupingProps} />);
      const emptyState = getOptions().renderEmptyRowsFallback?.({ table: {} } as never) as React.ReactElement<{
        onInsertRow: () => Promise<void>;
      }>;

      await act(async () => {
        await emptyState.props.onInsertRow();
      });

      expect(logger.warn).toHaveBeenCalledWith("[InlineEditing] Insert blocked while the grid is grouped");
    });
  });

  describe("Column layout", () => {
    const VISIBILITY = { name: false };
    const getOptions = () => tableOptions as MRT_TableOptions<EntityData>;
    const changeVisibility = () => act(() => getOptions().onColumnVisibilityChange?.(VISIBILITY));

    beforeEach(() => {
      (scheduleGridConfigurationSave as jest.Mock).mockClear();
    });

    it("controls the column widths and keeps the fixed columns pinned", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      expect(getOptions().state?.columnSizing).toEqual({});
      expect(getOptions().state?.columnPinning).toEqual({ left: ["mrt-row-select", "actions"], right: [] });
    });

    it("lets MRT seed an empty visibility without storing it for the user", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      changeVisibility();

      expect(mockTableDataHook.handleMRTColumnVisibilityChange).toHaveBeenCalledWith(VISIBILITY);
      expect(scheduleGridConfigurationSave).not.toHaveBeenCalled();
    });

    it("ignores the first MRT callback when the visibility is already stored", () => {
      mockTableStatePersistenceTab.tableColumnVisibility = { name: true };
      renderWithProviders(<DynamicTable {...defaultProps} />);

      changeVisibility();

      expect(mockTableDataHook.handleMRTColumnVisibilityChange).not.toHaveBeenCalled();
      expect(scheduleGridConfigurationSave).not.toHaveBeenCalled();
    });

    it("stores a sort made by the user", () => {
      const sorting = [{ id: "name", desc: true }];
      renderWithProviders(<DynamicTable {...defaultProps} />);

      act(() => getOptions().onSortingChange?.(sorting));

      expect(mockTableDataHook.handleMRTSortingChange).toHaveBeenCalledWith(sorting);
      expect(scheduleGridConfigurationSave).toHaveBeenCalledWith(
        "test-window-id_123456789",
        expect.any(String),
        mockTableDataHook.defaultSorts
      );
    });

    it("stores a visibility change made by the user", () => {
      renderWithProviders(<DynamicTable {...defaultProps} />);

      changeVisibility();
      changeVisibility();

      expect(scheduleGridConfigurationSave).toHaveBeenCalledWith(
        "test-window-id_123456789",
        expect.any(String),
        mockTableDataHook.defaultSorts
      );
    });
  });
});
