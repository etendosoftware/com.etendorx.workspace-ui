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
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import { FilterAlt } from "@mui/icons-material";
import { Box, IconButton, Tooltip } from "@mui/material";
import type { EntityData } from "@workspaceui/api-client/src/api/types";
import { GRID_BAR_BUTTON_SX } from "./processGridStyles";
import { type MRT_ColumnDef, MRT_SelectCheckbox, type MRT_TableInstance } from "material-react-table";

/** Height of each band of the grid header (labels on top, filters below), as in `components/Table/styles.ts`. */
const HEADER_BAND_HEIGHT = "28px";

/** Places the button on the filter band of the checkbox column, where the window grid draws its funnel. */
const FILTER_BAND_SX = {
  position: "absolute",
  top: HEADER_BAND_HEIGHT,
  left: 0,
  right: 0,
  height: HEADER_BAND_HEIGHT,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
} as const;

/** The round grid-bar button, smaller to fit the 28px filter band, in the ink of the drawn funnel. */
const CLEAR_BUTTON_SX = {
  ...GRID_BAR_BUTTON_SX,
  width: "1.5rem",
  height: "1.5rem",
  color: "var(--ui-text)",
} as const;

interface ClearColumnFiltersButtonProps {
  table: MRT_TableInstance<EntityData>;
  label: string;
}

/**
 * Funnel of the checkbox column of a process grid: removes every column filter (typed, picked or seeded by the
 * process), like the funnel of the Classic filter row. Unlike Classic it leaves the implicit filter alone, which
 * keeps its own button in the grid bar. Disabled while no column filter is applied.
 */
export const ClearColumnFiltersButton = ({ table, label }: ClearColumnFiltersButtonProps) => {
  const hasColumnFilters = table.getState().columnFilters.length > 0;

  return (
    <Box sx={FILTER_BAND_SX} data-testid="Box__302317">
      <Tooltip title={label} data-testid="Tooltip__302317">
        <span>
          <IconButton
            aria-label={label}
            disabled={!hasColumnFilters}
            onClick={() => table.setColumnFilters([])}
            size="small"
            sx={CLEAR_BUTTON_SX}
            data-testid="ClearColumnFiltersButton">
            <FilterAlt sx={{ fontSize: "14px" }} data-testid="FilterAlt__302317" />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
};

interface SelectColumnHeaderProps extends ClearColumnFiltersButtonProps {
  /** Whether the header shows the select-all checkbox (multiple selection), as the MRT default header does. */
  showSelectAll: boolean;
}

/** Header of the checkbox column of a process grid: the select-all checkbox and, below it, the clear-filters funnel. */
export const SelectColumnHeader = ({ table, label, showSelectAll }: SelectColumnHeaderProps) => (
  <>
    {showSelectAll && <MRT_SelectCheckbox table={table} data-testid="MRT_SelectCheckbox__302317" />}
    <ClearColumnFiltersButton table={table} label={label} data-testid="ClearColumnFiltersButton__302317" />
  </>
);

/**
 * Options of the checkbox column (`displayColumnDefOptions["mrt-row-select"]`) of a process grid: its header with the
 * select-all checkbox (multiple selection only) and the clear-filters funnel.
 */
export const buildSelectColumnDef = (
  clearFiltersLabel: string,
  showSelectAll: boolean
): Partial<MRT_ColumnDef<EntityData>> => ({
  Header: ({ table }) => (
    <SelectColumnHeader
      table={table}
      label={clearFiltersLabel}
      showSelectAll={showSelectAll}
      data-testid="SelectColumnHeader__302317"
    />
  ),
});
