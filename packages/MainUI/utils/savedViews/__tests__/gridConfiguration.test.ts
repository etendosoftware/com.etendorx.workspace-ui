import { fetchGridConfiguration, saveGridConfiguration } from "@workspaceui/api-client/src/api/gridConfiguration";
import { useWindowStore } from "@/stores/windowStore";
import { FIXED_PINNED_COLUMNS } from "@/utils/table/columnState";
import type { TableState } from "@/utils/window/constants";
import { resetSessionState } from "@/utils/session/resetSessionState";
import {
  buildColumnConfiguration,
  clearGridConfiguration,
  GRID_CONFIGURATION_SAVE_DELAY_MS,
  getSettledTabColumnConfiguration,
  loadTabColumnConfiguration,
  loadWindowGridConfiguration,
  preloadWindowGridConfiguration,
  scheduleGridConfigurationSave,
  toColumnTableState,
} from "../gridConfiguration";

jest.mock("@workspaceui/api-client/src/api/gridConfiguration", () => ({
  fetchGridConfiguration: jest.fn(),
  saveGridConfiguration: jest.fn(),
}));

jest.mock("@/utils/session/resetSessionState");

jest.mock("@/utils/logger", () => ({
  logger: { warn: jest.fn(), error: jest.fn() },
}));

const WINDOW_ID = "143";
const TAB_ID = "186";
const COLUMN = "Document No.";
const VISIBILITY = { [COLUMN]: true };
const ORDER = [COLUMN];
const SORTING = [{ id: COLUMN, desc: true }];
const DEFAULT_SORTS = [{ id: COLUMN, desc: false }];

const mockFetch = fetchGridConfiguration as jest.Mock;
const mockSave = saveGridConfiguration as jest.Mock;

let windowSequence = 0;
/** A fresh window identifier per test, like every window the user opens. */
const nextWindowIdentifier = () => `${WINDOW_ID}_${++windowSequence}`;

const makeTable = (overrides: Partial<TableState> = {}): TableState => ({
  filters: [],
  visibility: VISIBILITY,
  sorting: [],
  order: ORDER,
  isImplicitFilterApplied: undefined,
  ...overrides,
});

describe("gridConfiguration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useWindowStore.getState().cleanState();
    mockSave.mockResolvedValue({});
  });

  describe("buildColumnConfiguration / toColumnTableState", () => {
    it("omits the widths and the pinning left at their defaults", () => {
      expect(
        buildColumnConfiguration(makeTable({ pinning: { left: [...FIXED_PINNED_COLUMNS] } }), DEFAULT_SORTS)
      ).toEqual({
        version: 1,
        visibility: VISIBILITY,
        order: ORDER,
      });
    });

    it("keeps the widths, the sorting and only the columns the user pinned", () => {
      const table = makeTable({
        sizing: { [COLUMN]: 150 },
        pinning: { left: [...FIXED_PINNED_COLUMNS, COLUMN] },
        sorting: SORTING,
      });

      expect(buildColumnConfiguration(table, DEFAULT_SORTS)).toEqual({
        version: 1,
        visibility: VISIBILITY,
        order: ORDER,
        sizing: { [COLUMN]: 150 },
        pinning: { left: [COLUMN] },
        sorting: SORTING,
        userSorted: true,
      });
    });

    it("does not store the default sort the grid shows in its state", () => {
      const configuration = buildColumnConfiguration(makeTable({ sorting: DEFAULT_SORTS }), DEFAULT_SORTS);

      expect(configuration).toEqual({ version: 1, visibility: VISIBILITY, order: ORDER });
    });

    it("stores the sorting of a tab without a default sort", () => {
      expect(buildColumnConfiguration(makeTable({ sorting: SORTING }), [])).toMatchObject({
        sorting: SORTING,
        userSorted: true,
      });
    });

    it("restores the stored sorting", () => {
      expect(
        toColumnTableState({ version: 1, visibility: VISIBILITY, order: ORDER, sorting: SORTING }).sorting
      ).toEqual(SORTING);
    });

    it("resolves a stored configuration with defaults for the missing parts", () => {
      expect(toColumnTableState({ version: 1, visibility: VISIBILITY, order: ORDER })).toEqual({
        visibility: VISIBILITY,
        order: ORDER,
        sizing: {},
        pinning: { left: [...FIXED_PINNED_COLUMNS], right: [] },
      });
    });
  });

  describe("loadTabColumnConfiguration", () => {
    it.each([
      { stored: "chosen by the user", mark: { userSorted: true }, expectedSorting: SORTING },
      { stored: "before the mark existed", mark: {}, expectedSorting: undefined },
    ])("resolves the sorting stored $stored and always keeps the columns", async ({ mark, expectedSorting }) => {
      const columns = { version: 1, visibility: VISIBILITY, order: ORDER, sizing: { [COLUMN]: 150 } };
      mockFetch.mockResolvedValue({
        windowId: WINDOW_ID,
        configuration: { [TAB_ID]: { ...columns, sorting: SORTING, ...mark } },
      });

      const configuration = await loadTabColumnConfiguration(nextWindowIdentifier(), TAB_ID);

      expect(configuration).toMatchObject(columns);
      expect(configuration?.sorting).toEqual(expectedSorting);
    });

    it("shares one request per window and returns the configuration of the tab", async () => {
      const configuration = { version: 1, visibility: VISIBILITY, order: ORDER };
      mockFetch.mockResolvedValue({ windowId: WINDOW_ID, configuration: { [TAB_ID]: configuration } });
      const windowIdentifier = nextWindowIdentifier();

      await expect(loadTabColumnConfiguration(windowIdentifier, TAB_ID)).resolves.toEqual(configuration);
      await expect(loadTabColumnConfiguration(windowIdentifier, "other-tab")).resolves.toBeNull();
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(WINDOW_ID);
    });

    it("loads the configuration again after a logout", async () => {
      mockFetch.mockResolvedValue({ windowId: WINDOW_ID, configuration: {} });
      const windowIdentifier = nextWindowIdentifier();
      await loadTabColumnConfiguration(windowIdentifier, TAB_ID);

      resetSessionState();
      await loadTabColumnConfiguration(windowIdentifier, TAB_ID);

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("behaves as nothing stored when the request fails", async () => {
      mockFetch.mockRejectedValue(new Error("boom"));

      await expect(loadTabColumnConfiguration(nextWindowIdentifier(), TAB_ID)).resolves.toBeNull();
    });

    it("shares the window request it started with the tabs that ask later", async () => {
      const configuration = { version: 1, visibility: VISIBILITY, order: ORDER };
      mockFetch.mockResolvedValue({ windowId: WINDOW_ID, configuration: { [TAB_ID]: configuration } });
      const windowIdentifier = nextWindowIdentifier();

      await expect(loadWindowGridConfiguration(windowIdentifier)).resolves.toEqual({ [TAB_ID]: configuration });
      await expect(loadTabColumnConfiguration(windowIdentifier, TAB_ID)).resolves.toEqual(configuration);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("getSettledTabColumnConfiguration", () => {
    const configuration = { version: 1, visibility: VISIBILITY, order: ORDER };

    /** Window request that answers only when the test says so. */
    const givenPendingRequest = () => {
      let answer: (value: unknown) => void = () => undefined;
      mockFetch.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );
      return () => answer({ windowId: WINDOW_ID, configuration: { [TAB_ID]: configuration } });
    };

    it("is unknown until the window request answers, then gives the tab configuration or null", async () => {
      const answer = givenPendingRequest();
      const windowIdentifier = nextWindowIdentifier();
      const request = loadWindowGridConfiguration(windowIdentifier);

      expect(getSettledTabColumnConfiguration(windowIdentifier, TAB_ID)).toBeUndefined();
      answer();
      await request;

      expect(getSettledTabColumnConfiguration(windowIdentifier, TAB_ID)).toEqual(configuration);
      expect(getSettledTabColumnConfiguration(windowIdentifier, "other-tab")).toBeNull();
    });

    it("forgets the answers on logout, also one that arrives after it", async () => {
      mockFetch.mockResolvedValue({ windowId: WINDOW_ID, configuration: {} });
      const answered = nextWindowIdentifier();
      await loadWindowGridConfiguration(answered);
      const answer = givenPendingRequest();
      const late = nextWindowIdentifier();
      const request = loadWindowGridConfiguration(late);

      resetSessionState();
      answer();
      await request;

      expect(getSettledTabColumnConfiguration(answered, TAB_ID)).toBeUndefined();
      expect(getSettledTabColumnConfiguration(late, TAB_ID)).toBeUndefined();
    });
  });

  describe("preloadWindowGridConfiguration", () => {
    beforeEach(() => {
      resetSessionState();
      mockFetch.mockResolvedValue({ windowId: WINDOW_ID, configuration: {} });
    });

    it("loads the configuration of a hovered window, and its opening takes it without asking again", async () => {
      preloadWindowGridConfiguration(WINDOW_ID);
      await loadWindowGridConfiguration(nextWindowIdentifier());

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(WINDOW_ID);
    });

    it("asks again when the user changed the columns after the window was hovered", async () => {
      preloadWindowGridConfiguration(WINDOW_ID);

      scheduleGridConfigurationSave(nextWindowIdentifier(), TAB_ID, DEFAULT_SORTS);
      await loadWindowGridConfiguration(nextWindowIdentifier());

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("scheduleGridConfigurationSave / clearGridConfiguration", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("stores the latest state of the tab once after a burst of changes", () => {
      const windowIdentifier = nextWindowIdentifier();
      const store = useWindowStore.getState();
      store.setTableVisibility(windowIdentifier, TAB_ID, VISIBILITY);
      store.setTableOrder(windowIdentifier, TAB_ID, ORDER);
      store.setTableSorting(windowIdentifier, TAB_ID, DEFAULT_SORTS);

      scheduleGridConfigurationSave(windowIdentifier, TAB_ID, DEFAULT_SORTS);
      store.setTableSizing(windowIdentifier, TAB_ID, { [COLUMN]: 90 });
      scheduleGridConfigurationSave(windowIdentifier, TAB_ID, DEFAULT_SORTS);
      jest.advanceTimersByTime(GRID_CONFIGURATION_SAVE_DELAY_MS);

      expect(mockSave).toHaveBeenCalledTimes(1);
      expect(mockSave).toHaveBeenCalledWith(WINDOW_ID, TAB_ID, {
        version: 1,
        visibility: VISIBILITY,
        order: ORDER,
        sizing: { [COLUMN]: 90 },
      });
    });

    it("drops the pending saves on logout", () => {
      const windowIdentifier = nextWindowIdentifier();
      useWindowStore.getState().setTableOrder(windowIdentifier, TAB_ID, ORDER);
      scheduleGridConfigurationSave(windowIdentifier, TAB_ID, DEFAULT_SORTS);

      resetSessionState();
      jest.advanceTimersByTime(GRID_CONFIGURATION_SAVE_DELAY_MS);

      expect(mockSave).not.toHaveBeenCalled();
    });

    it("skips the save when the tab is no longer open", () => {
      scheduleGridConfigurationSave(nextWindowIdentifier(), TAB_ID, DEFAULT_SORTS);
      jest.advanceTimersByTime(GRID_CONFIGURATION_SAVE_DELAY_MS);

      expect(mockSave).not.toHaveBeenCalled();
    });

    it("removes the stored configuration and drops the pending save", async () => {
      const windowIdentifier = nextWindowIdentifier();
      useWindowStore.getState().setTableOrder(windowIdentifier, TAB_ID, ORDER);
      scheduleGridConfigurationSave(windowIdentifier, TAB_ID, DEFAULT_SORTS);

      await clearGridConfiguration(windowIdentifier, TAB_ID);
      jest.advanceTimersByTime(GRID_CONFIGURATION_SAVE_DELAY_MS);

      expect(mockSave).toHaveBeenCalledTimes(1);
      expect(mockSave).toHaveBeenCalledWith(WINDOW_ID, TAB_ID, null);
    });

    it("logs a failed save without throwing", async () => {
      mockSave.mockRejectedValue(new Error("boom"));

      await expect(clearGridConfiguration(nextWindowIdentifier(), TAB_ID)).resolves.toBeUndefined();
    });
  });
});
