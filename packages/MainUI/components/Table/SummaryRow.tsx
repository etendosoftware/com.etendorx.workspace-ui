import type React from "react";
import { useEffect, useRef } from "react";
import type { MRT_TableInstance } from "material-react-table";
import type { EntityData } from "@workspaceui/api-client/src/api/types";
import type { SummaryType } from "./HeaderContextMenu";

interface SummaryRowProps {
  table: MRT_TableInstance<EntityData>;
  summaryState: Record<string, SummaryType>;
  summaryResult: Record<string, number | string>;
  isSummaryLoading: boolean;
  tableContainerRef: React.RefObject<HTMLDivElement>;
  /** Label of a summary function (translated); without it the function name is shown. */
  getSummaryLabel?: (type: SummaryType) => string;
  /** Text of a summary value (with its column's format); without it the value is shown as it comes. */
  formatSummary?: (columnId: string, type: SummaryType, value: number | string) => string;
}

/** The content of a summary cell: the function label and the value (also used by grids that draw the summary in
 * their own footer cells). */
export const SummaryCellContent = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-center font-bold text-xs overflow-hidden w-full">
    <span className="mr-2 text-(--color-neutral-60) uppercase flex-shrink-0">{label}:</span>
    <span className="text-(--color-neutral-90) truncate">{value}</span>
  </div>
);

export const SummaryRow: React.FC<SummaryRowProps> = ({
  table,
  summaryState,
  summaryResult,
  isSummaryLoading,
  tableContainerRef,
  getSummaryLabel,
  formatSummary,
}) => {
  const rowRef = useRef<HTMLDivElement>(null);

  // Sync scroll with table container
  useEffect(() => {
    const tableContainer = tableContainerRef.current;
    const rowContainer = rowRef.current;

    if (!tableContainer || !rowContainer) return;

    // Don't set up scroll if no summaries are active
    if (Object.keys(summaryState).length === 0) {
      return;
    }

    let scrollableElement: HTMLElement | null = null;
    let handleScroll: (() => void) | null = null;

    // Small delay to ensure DOM is fully rendered
    const timeoutId = setTimeout(() => {
      // Find any element with overflow-x
      const allDivs = tableContainer.querySelectorAll("div");

      allDivs.forEach((div) => {
        const style = window.getComputedStyle(div);
        if (style.overflowX === "auto" || style.overflowX === "scroll") {
          if (!scrollableElement) {
            scrollableElement = div as HTMLElement;
          }
        }
      });

      if (!scrollableElement) {
        scrollableElement = tableContainer;
      }

      handleScroll = () => {
        if (rowContainer && scrollableElement) {
          rowContainer.scrollLeft = scrollableElement.scrollLeft;
        }
      };

      scrollableElement.addEventListener("scroll", handleScroll);

      // Initial sync
      handleScroll();
    }, 300);

    return () => {
      clearTimeout(timeoutId);
      if (scrollableElement && handleScroll) {
        scrollableElement.removeEventListener("scroll", handleScroll);
      }
    };
  }, [tableContainerRef, table, summaryState]);

  if (Object.keys(summaryState).length === 0) {
    return null;
  }

  // Only after the early return: the column model is recomputed on demand, and without summaries (the
  // usual case) nothing else asks for it while the grid is hidden behind the form.
  const visibleColumns = table.getVisibleLeafColumns();

  return (
    <div
      ref={rowRef}
      className="flex overflow-hidden border-t border-gray-200 bg-gray-50 w-full min-h-[40px]"
      style={{
        // Match the table width logic if needed, but usually flex + widths works
        minWidth: "100%",
      }}>
      {visibleColumns.map((column) => {
        const columnId = column.id;
        const summaryType = summaryState[columnId];
        const result = summaryResult[columnId];

        // Get width from column definition
        const width = column.getSize();

        let displayValue: React.ReactNode = null;

        if (summaryType) {
          if (isSummaryLoading) {
            displayValue = "Loading...";
          } else if (result !== null && result !== undefined) {
            displayValue = formatSummary ? formatSummary(columnId, summaryType, result) : result;
          }
        }

        return (
          <div
            key={column.id}
            className="flex items-center px-4 py-2 flex-shrink-0 border-r border-gray-200 last:border-r-0 overflow-hidden"
            style={{
              width: width,
              minWidth: width,
              maxWidth: width,
            }}>
            {summaryType && (
              <SummaryCellContent
                label={getSummaryLabel ? getSummaryLabel(summaryType) : summaryType}
                value={displayValue}
                data-testid="SummaryCellContent__8ca888"
              />
            )}
          </div>
        );
      })}
    </div>
  );
};
