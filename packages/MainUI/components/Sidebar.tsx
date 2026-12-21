"use client";

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "@workspaceui/componentlibrary/src/components/Drawer/index";
import EtendoLogotype from "../public/etendo.png";
import { useTranslation } from "../hooks/useTranslation";
import { useExpandedMenuItems } from "../hooks/useExpandedMenuItems";
import { useUserStore } from "@/stores/userStore";
import { RecentlyViewed } from "./Drawer/RecentlyViewed";
import type { Menu } from "@workspaceui/api-client/src/api/types";
import { useMenuTranslation } from "../hooks/useMenuTranslation";
import { createSearchIndex, filterItems } from "@workspaceui/componentlibrary/src/utils/searchUtils";
import { useLanguage } from "@/contexts/language";
import { useMenu } from "@/hooks/useMenu";
import { preloadWindowViewSettings } from "@/utils/savedViews/defaultViews";
import { useWindowStore } from "@/stores/windowStore";
import type { ProcessDefinitionButton } from "./ProcessModal/types";
import ProcessDefinitionModal from "./ProcessModal/ProcessDefinitionModal";
import { FavoritesDrawerContext } from "@workspaceui/componentlibrary/src/components/Drawer/FavoritesDrawerContext";
import { useFavoritesStore } from "@/stores/favoritesStore";
import { useMetadataZustandStore } from "@/stores/metadataStore";
import { useMenuProcessModalStore } from "@/stores/menuProcessModalStore";
import { useOpenMenuEntry } from "@/hooks/useOpenMenuEntry";
import { resolveCatalogLabel } from "@/utils/catalogLabel";
import { type CompanyMenuLogo, useCompanyMenuLogo } from "@/hooks/useCompanyMenuLogo";
import BrandLogo from "./Branding/BrandLogo";

/** Message of the Quick Launch of Classic when the menu search matches no entry. */
export const MENU_SEARCH_EMPTY_MESSAGE = "OBUISC_ListGrid.emptyMessage";

/** Height of the company logo in the sidebar header: the one of the Etendo logo it replaces. */
const COMPANY_LOGO_HEIGHT_CLASS = "h-9";

/**
 * What the sidebar header shows instead of the Etendo logo and title: the company menu logo once loaded, an empty
 * slot of its height while it loads, and nothing (the Etendo logo) when there is none or it failed.
 */
const renderCompanyMenuLogo = ({ url, loading, markBroken }: CompanyMenuLogo, alt: string): ReactNode => {
  if (url) {
    return (
      <BrandLogo
        src={url}
        alt={alt}
        className={COMPANY_LOGO_HEIGHT_CLASS}
        onLoadError={markBroken}
        data-testid="Sidebar__companyLogo"
      />
    );
  }
  if (loading) {
    return <span className={COMPANY_LOGO_HEIGHT_CLASS} aria-hidden="true" />;
  }
  return undefined;
};

const isProcessDefinitionMenuItem = (item: Menu): boolean => {
  return item.type === "ProcessDefinition" && !!item.id;
};

const isReportAndProcessMenuItem = (item: Menu): boolean => {
  return item.type === "Process" && !!item.id;
};

const mapMenuToProcessDefinitionButton = (item: Menu): ProcessDefinitionButton | null => {
  if (!isProcessDefinitionMenuItem(item) && !isReportAndProcessMenuItem(item)) {
    return null;
  }

  // Determine the correct Process ID to use
  // We prioritize processDefinitionId as it is specific to this item type
  // Fallback to processId or item.id
  const targetProcessId = item.processDefinitionId || item.processId || item.id;

  if (item.type === "ProcessDefinition") {
    // Performance: Debug log removed
  }

  // Create a minimal ProcessDefinitionButton structure
  // The ProcessDefinitionModal will load the full process definition metadata using the ID
  return {
    id: item.id,
    name: item.name,
    action: "P",
    enabled: true,
    visible: true,
    processId: targetProcessId,
    buttonText: item.name,
    processInfo: {
      loadFunction: "",
      searchKey: "",
      clientSideValidation: "",
      _entityName: "ADProcess",
      id: targetProcessId,
      name: item.name,
      javaClassName: "",
      parameters: [],
    },
    processDefinition: {
      id: targetProcessId,
      name: item.name,
      description: item.description || "",
      javaClassName: "",
      parameters: {},
    },
  } as unknown as ProcessDefinitionButton;
};

/**
 * Main Sidebar Component for Etendo WorkspaceUI
 *
 * Provides the primary navigation interface for the Etendo ERP system, featuring:
 * - Hierarchical menu navigation with search capabilities
 * - Multi-window management and navigation
 * - Recently viewed items tracking
 * - Real-time language and role switching
 * - Optimistic UI updates for better user experience
 *
 * The sidebar integrates with Etendo Classic backend to fetch menu metadata
 * and manages complex navigation states through URL parameters, supporting
 * multiple concurrent windows with persistent state.
 *
 * @returns The complete sidebar navigation component
 */
export default function Sidebar() {
  const { t } = useTranslation();
  const token = useUserStore((s) => s.token);
  const currentRole = useUserStore((s) => s.currentRole);
  const prevRole = useUserStore((s) => s.prevRole);
  const { language, prevLanguage, getLabel } = useLanguage();
  const { translateMenuItem } = useMenuTranslation();
  const menu = useMenu(token, currentRole || undefined, language);
  const windowsObj = useWindowStore((s) => s.windows);
  const activeWindow = useMemo(() => {
    const wins = Object.values(windowsObj);
    return wins.find((w) => w.isActive) ?? null;
  }, [windowsObj]);
  const prefetchWindowData = useMetadataZustandStore((s) => s.prefetchWindowData);
  const companyMenuLogo = useCompanyMenuLogo();
  const hoverDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleItemHover = useCallback(
    (item: Menu) => {
      const { windowId } = item;
      if (item.type !== "Window" || !windowId) {
        return;
      }

      if (hoverDebounceRef.current) {
        clearTimeout(hoverDebounceRef.current);
      }

      hoverDebounceRef.current = setTimeout(() => {
        prefetchWindowData(windowId);
        // The grids of the window wait for its saved views and stored columns when it opens
        preloadWindowViewSettings(windowId);
      }, 150);
    },
    [prefetchWindowData]
  );

  const [searchValue, setSearchValue] = useState("");
  const currentRoleId = currentRole?.id ?? "";
  const { expandedItems, setExpandedItems } = useExpandedMenuItems(currentRoleId);
  const [pendingWindowId, setPendingWindowId] = useState<string | undefined>(undefined);
  const showProcessDefinitionModal = useMenuProcessModalStore((s) => s.isOpen);
  const selectedProcessDefinitionButton = useMenuProcessModalStore((s) => s.button);
  const processType = useMenuProcessModalStore((s) => s.processType);
  const handleCloseProcessDefinitionModal = useMenuProcessModalStore((s) => s.close);

  const searchIndex = useMemo(() => createSearchIndex(menu), [menu]);
  const noResultsLabel = resolveCatalogLabel(MENU_SEARCH_EMPTY_MESSAGE, "drawer.noResults", { getLabel, t });
  const { filteredItems, searchExpandedItems } = useMemo(() => {
    const result = filterItems(menu, searchValue, searchIndex);
    return result;
  }, [menu, searchValue, searchIndex]);

  /**
   * Handles menu item clicks with the opener shared by every place that opens menu entries
   * ({@link useOpenMenuEntry}): process-like entries open the menu process modal hosted below, Classic
   * entries their Classic page, windows the multi-window system and external entries their link. When an
   * entry cannot be opened, the user is told so.
   *
   * Window entries set pendingWindowId at once, for visual feedback before state synchronization completes.
   */
  const handleClick = useOpenMenuEntry({ onOpenWindow: setPendingWindowId });

  /**
   * Memoized search context object passed to the Drawer component.
   *
   * Contains all search-related state and functions:
   * - searchValue: Current search input
   * - setSearchValue: Function to update search input
   * - filteredItems: Menu items matching search criteria
   * - searchExpandedItems: Items expanded due to search results
   * - expandedItems: User-manually expanded items
   * - setExpandedItems: Function to update expanded items
   * - searchIndex: Pre-computed search index for performance
   */
  const searchContext = useMemo(
    () => ({
      searchValue,
      setSearchValue,
      filteredItems,
      searchExpandedItems,
      expandedItems,
      setExpandedItems,
      searchIndex,
    }),
    [expandedItems, filteredItems, searchExpandedItems, searchIndex, searchValue]
  );

  /**
   * Memoized callback to get translated menu item names.
   * Wraps the translateMenuItem function for consistent usage across the component.
   *
   * @param item - Menu item to translate
   * @returns Translated name for the menu item
   */
  const getTranslatedName = useCallback((item: Menu) => translateMenuItem(item), [translateMenuItem]);

  /**
   * Effect to reset search when role or language changes.
   *
   * Clears the search input when:
   * - User switches to a different role (different menu permissions)
   * - User changes the interface language (menu items need retranslation)
   *
   * This ensures a clean slate when the menu context fundamentally changes.
   */
  useEffect(() => {
    if ((prevRole && prevRole?.id !== currentRole?.id) || prevLanguage !== language) {
      setSearchValue("");
    }
  }, [currentRole?.id, language, prevLanguage, prevRole]);

  const currentWindowId = activeWindow?.windowId;

  useEffect(() => {
    if (pendingWindowId && currentWindowId === pendingWindowId) {
      setPendingWindowId(undefined);
    }
  }, [currentWindowId, pendingWindowId]);

  const favoriteWindowIds = useFavoritesStore((s) => s.favoriteWindowIds);
  const toggle = useFavoritesStore((s) => s.toggle);
  const setMenuMap = useFavoritesStore((s) => s.setMenuMap);
  // Reactive: new reference when favoriteWindowIds changes, so FavoritesDrawerContext consumers re-render.
  const isFavorite = useCallback((windowId: string) => favoriteWindowIds.has(windowId), [favoriteWindowIds]);

  // Build windowId→menuId map from the flat menu tree so the breadcrumb
  // can look up the menuId for the current window without prop drilling.
  useEffect(() => {
    function collect(items: Menu[], map: Map<string, string>) {
      for (const item of items) {
        if (item.windowId) map.set(item.windowId, item.id);
        if (item.children?.length) collect(item.children, map);
      }
    }
    const map = new Map<string, string>();
    if (menu?.length) collect(menu, map);
    setMenuMap(map);
  }, [menu, setMenuMap]);

  const favoritesDrawerValue = useMemo(
    () => ({
      isFavorite,
      toggle: (item: Menu) => {
        if (item.windowId) toggle(item.id, item.windowId);
      },
      addLabel: t("common.addToFavorites"),
      removeLabel: t("common.removeFromFavorites"),
    }),
    [isFavorite, toggle, t]
  );

  return (
    <FavoritesDrawerContext.Provider value={favoritesDrawerValue}>
      <>
        <Drawer
          key={currentRoleId}
          windowId={currentWindowId}
          pendingWindowId={pendingWindowId}
          logo={EtendoLogotype.src}
          brandLogo={renderCompanyMenuLogo(companyMenuLogo, t("drawer.companyLogo"))}
          title={t("common.etendo")}
          menuToggleLabels={{ open: t("drawer.openMenu"), close: t("drawer.closeMenu") }}
          searchLabel={t("drawer.search")}
          searchPlaceholder={t("table.tooltips.search")}
          items={menu}
          onClick={handleClick}
          onReportClick={handleClick}
          onProcessClick={handleClick}
          onItemHover={handleItemHover}
          getTranslatedName={getTranslatedName}
          RecentlyViewedComponent={RecentlyViewed}
          searchContext={searchContext}
          noResultsLabel={noResultsLabel}
          data-testid="Drawer__6c6035"
        />
        <ProcessDefinitionModal
          type={processType}
          open={showProcessDefinitionModal}
          onClose={handleCloseProcessDefinitionModal}
          button={selectedProcessDefinitionButton}
          data-testid="ProcessDefinitionModal__sidebar"
        />
      </>
    </FavoritesDrawerContext.Provider>
  );
}
