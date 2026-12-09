import { fireEvent, render, screen } from "@testing-library/react";
import type { FavoritesWidgetData } from "@workspaceui/api-client/src/api/dashboard";
import FavoritesRenderer from "@/screens/Home/widgets/renderers/FavoritesRenderer";
import { WIDGET_CHIP_CLASSES, WIDGET_EMPTY_TEXT_CLASSES } from "../chipClasses";

const WINDOW_ID = "143";
const SALES_ORDER = "Sales Order";
const PRODUCT = "Product";
const ITEM_TEST_ID = `FavoritesRenderer__item_${WINDOW_ID}`;
const EMPTY_TEST_ID = "FavoritesRenderer__empty";

const mockSeed = jest.fn();
const mockPrefetchOnHover = jest.fn();
const mockOpenStoredMenuEntry = jest.fn();

jest.mock("@/hooks/useOpenStoredMenuEntry", () => ({
  useOpenStoredMenuEntry: () => mockOpenStoredMenuEntry,
}));

jest.mock("@/stores/favoritesStore", () => ({
  useFavoritesStore: (selector: (state: unknown) => unknown) => selector({ seed: mockSeed }),
}));

jest.mock("@/hooks/usePrefetchWindowOnHover", () => ({
  usePrefetchWindowOnHover: () => mockPrefetchOnHover,
}));

const mockGetCachedMenu = jest.fn(() => [] as unknown[]);
jest.mock("@workspaceui/api-client/src/api/metadata", () => ({
  Metadata: { getCachedMenu: () => mockGetCachedMenu() },
}));

jest.mock("@/hooks/useLiveMenu", () => ({ useLiveMenu: () => mockGetCachedMenu() }));

const dataWith = (items: Array<{ windowId: string; label: string }>) => ({ items }) as unknown as FavoritesWidgetData;

describe("FavoritesRenderer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCachedMenu.mockReturnValue([]);
  });

  it("shows a dash when there are no favorites", () => {
    render(<FavoritesRenderer data={dataWith([])} />);

    expect(screen.getByTestId(EMPTY_TEST_ID)).toBeInTheDocument();
    expect(screen.queryByTestId("FavoritesRenderer__list")).not.toBeInTheDocument();
  });

  it("uses the light chips and the contrast-safe empty text of the other list widgets", () => {
    const { unmount } = render(<FavoritesRenderer data={dataWith([])} />);
    expect(screen.getByTestId(EMPTY_TEST_ID)).toHaveClass(...WIDGET_EMPTY_TEXT_CLASSES.split(" "));
    unmount();

    render(<FavoritesRenderer data={dataWith([{ windowId: WINDOW_ID, label: SALES_ORDER }])} />);
    expect(screen.getByTestId(ITEM_TEST_ID)).toHaveClass(...WIDGET_CHIP_CLASSES.split(" "));
  });

  it("lists each favorite by its label", () => {
    render(
      <FavoritesRenderer
        data={dataWith([
          { windowId: WINDOW_ID, label: SALES_ORDER },
          { windowId: "140", label: PRODUCT },
        ])}
      />
    );

    expect(screen.getByTestId(ITEM_TEST_ID)).toHaveTextContent(SALES_ORDER);
    expect(screen.getByTestId("FavoritesRenderer__item_140")).toHaveTextContent(PRODUCT);
  });

  it("keeps a long label on one line and shows it whole on hover", () => {
    render(<FavoritesRenderer data={dataWith([{ windowId: WINDOW_ID, label: SALES_ORDER }])} />);

    const item = screen.getByTestId(ITEM_TEST_ID);
    expect(item).toHaveClass("truncate", "whitespace-nowrap");
    expect(item).toHaveAttribute("title", SALES_ORDER);
  });

  it("seeds the favorites store with the items", () => {
    const data = dataWith([{ windowId: WINDOW_ID, label: SALES_ORDER }]);

    render(<FavoritesRenderer data={data} />);

    expect(mockSeed).toHaveBeenCalledWith((data as unknown as { items: unknown }).items);
  });

  it("opens the window of a favorite as the menu does, with its label as name", () => {
    render(<FavoritesRenderer data={dataWith([{ windowId: WINDOW_ID, label: SALES_ORDER }])} />);

    fireEvent.click(screen.getByTestId(ITEM_TEST_ID));

    expect(mockOpenStoredMenuEntry).toHaveBeenCalledWith({
      id: WINDOW_ID,
      windowId: WINDOW_ID,
      type: "Window",
      name: SALES_ORDER,
    });
  });

  it("prefetches the window when a favorite is hovered or focused", () => {
    render(<FavoritesRenderer data={dataWith([{ windowId: WINDOW_ID, label: SALES_ORDER }])} />);
    const item = screen.getByTestId(ITEM_TEST_ID);

    fireEvent.mouseEnter(item);
    fireEvent.focus(item);

    expect(mockPrefetchOnHover).toHaveBeenCalledTimes(2);
    expect(mockPrefetchOnHover).toHaveBeenCalledWith(WINDOW_ID);
  });

  describe("favorites the role can no longer open (ETP-6431)", () => {
    const salesOrderEntry = { id: "MENU_143", name: SALES_ORDER, type: "Window", windowId: WINDOW_ID };
    const twoFavorites = dataWith([
      { windowId: WINDOW_ID, label: SALES_ORDER },
      { windowId: "140", label: PRODUCT },
    ]);

    it("offers only the favorites of the role's menu", () => {
      mockGetCachedMenu.mockReturnValue([salesOrderEntry]);
      render(<FavoritesRenderer data={twoFavorites} />);

      expect(screen.getByTestId(ITEM_TEST_ID)).toBeInTheDocument();
      expect(screen.queryByTestId("FavoritesRenderer__item_140")).not.toBeInTheDocument();
    });

    it("shows the empty state when no favorite is in the role's menu, keeping the store seeded", () => {
      mockGetCachedMenu.mockReturnValue([{ ...salesOrderEntry, windowId: "999" }]);
      render(<FavoritesRenderer data={twoFavorites} />);

      expect(screen.getByTestId(EMPTY_TEST_ID)).toBeInTheDocument();
      expect(mockSeed).toHaveBeenCalledWith((twoFavorites as unknown as { items: unknown }).items);
    });
  });
});
