import type { Field, EntityData } from "@workspaceui/api-client/src/api/types";
import { Chip } from "@mui/material";
import IconButton from "@workspaceui/componentlibrary/src/components/IconButton";
import SearchIcon from "@workspaceui/componentlibrary/src/assets/icons/search.svg";
import { type KeyboardEvent, useCallback, useMemo, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "@/hooks/useTranslation";
import { NOT_TABBABLE } from "@/utils/form/focus";
import { fullTextProps } from "@/utils/form/fullText";
import { isSelectorPopupShortcut } from "@/utils/form/keyboard";
import { parseCsvIds, parseCsvIdentifiers, toCsv, toCsvIdentifiers } from "@/utils/form/selectors/multiSelectorCsv";
import SelectorModal from "./SelectorModal";
import { getSearchActionClassName } from "./components/Select/FieldTrailingAction";

type MultiRecordSelectorProps = {
  field: Field;
  isReadOnly?: boolean;
};

type ChipItem = { id: string; label: string };

const IDENTIFIER_SUFFIX = "$_identifier";

/**
 * Renders a multi-record picker with inline chips. A click on the box (anywhere but
 * on a chip) or on its search button opens `SelectorModal` in multi-select mode. The form stores the selection as two
 * comma-separated strings (Classic-compatible):
 *   - `field.hqlName`              → "id1,id2,id3"
 *   - `field.hqlName$_identifier`  → "Label 1, Label 2, Label 3"
 *
 * When the form is hydrated from process defaults without `$_identifier`, chips
 * fall back to the raw ID as label (no crash). Identifier resolution via lazy
 * fetch is intentionally out of scope here.
 */
const MultiRecordSelector = ({ field, isReadOnly = false }: MultiRecordSelectorProps) => {
  const { t } = useTranslation();
  const { setValue } = useFormContext();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fieldName = field.hqlName;
  const identifierFieldName = `${fieldName}${IDENTIFIER_SUFFIX}`;

  const idsCsv = useWatch({ name: fieldName }) as string | undefined;
  const labelsCsv = useWatch({ name: identifierFieldName }) as string | undefined;

  const items = useMemo<ChipItem[]>(() => {
    const ids = parseCsvIds(idsCsv);
    const labels = parseCsvIdentifiers(labelsCsv);
    return ids.map((id, idx) => ({ id, label: labels[idx] ?? id }));
  }, [idsCsv, labelsCsv]);

  const persistSelection = useCallback(
    (nextItems: ChipItem[]) => {
      setValue(fieldName, toCsv(nextItems.map((i) => i.id)), { shouldValidate: true, shouldDirty: true });
      setValue(identifierFieldName, toCsvIdentifiers(nextItems.map((i) => i.label)), { shouldDirty: true });
    },
    [fieldName, identifierFieldName, setValue]
  );

  const handleRemove = useCallback(
    (id: string) => {
      persistSelection(items.filter((item) => item.id !== id));
    },
    [items, persistSelection]
  );

  const handleConfirm = useCallback(
    (records: EntityData[]) => {
      const nextItems: ChipItem[] = records.map((record) => ({
        id: String(record.id),
        label: String(record._identifier ?? record.id),
      }));
      persistSelection(nextItems);
    },
    [persistSelection]
  );

  const openModal = useCallback(() => setIsModalOpen(true), []);

  // Ctrl+Enter opens the popup, as in the other selectors (Classic `Selector_ShowPopup`). The field around it must
  // not open its own single-record popup too.
  const handleTriggerKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (!isSelectorPopupShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
      openModal();
    },
    [openModal]
  );

  const initialSelectedIds = useMemo(() => items.map((i) => i.id), [items]);
  const initialSelectedIdentifiersById = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i.label])), [items]);

  return (
    <>
      <div className="flex w-full items-center gap-1" data-testid={`MultiRecordSelectorRoot__${field.id}`}>
        <div className="flex-grow min-w-0 font-['Inter'] font-medium">
          <div
            className={[
              "relative w-full flex flex-nowrap items-center",
              "px-3 rounded-t tracking-normal h-10.5",
              "border-0 border-b-2 transition-colors",
              "bg-(--color-transparent-neutral-5) border-(--color-transparent-neutral-30)",
              "text-(--color-transparent-neutral-80) text-sm leading-5",
              isReadOnly
                ? "cursor-not-allowed bg-transparent rounded-t-lg border-dotted border-(--color-transparent-neutral-40)"
                : "hover:border-(--color-transparent-neutral-100) hover:bg-(--color-transparent-neutral-10)",
            ].join(" ")}
            data-testid={`MultiRecordSelectorBox__${field.id}`}>
            {/* The whole box opens the popup. The button lies behind the chips instead of wrapping them, because a
                button cannot contain other controls (the delete icon of each chip); the chips area is only as wide as
                its chips, so every free spot of the box belongs to the button. */}
            {!isReadOnly && (
              <button
                type="button"
                onClick={openModal}
                onKeyDown={handleTriggerKeyDown}
                aria-label={`${t("table.tooltips.search")} ${field.name}`}
                aria-haspopup="dialog"
                className="absolute inset-0 w-full px-3 rounded-t text-left text-baseline-60 truncate cursor-pointer"
                data-testid={`MultiRecordSelectorTrigger__${field.id}`}>
                {items.length === 0 && t("form.select.placeholder")}
              </button>
            )}
            <div
              className="relative mr-2 flex min-w-0 max-h-full flex-nowrap items-center gap-1 py-1 overflow-x-auto overflow-y-hidden"
              {...fullTextProps(items.map((item) => item.label).join(", "))}
              data-testid={`MultiRecordSelectorChips__${field.id}`}>
              {items.map((item) => (
                <Chip
                  key={item.id}
                  label={item.label}
                  size="small"
                  className="flex-shrink-0"
                  onDelete={isReadOnly ? undefined : () => handleRemove(item.id)}
                  data-testid={`MultiRecordSelectorChip__${item.id}`}
                />
              ))}
            </div>
            {/* The magnifier sits inside the box, like the one of the FK selectors, so the field keeps the width of
                its column. The keyboard uses the button of the box, which does the same. */}
            {!isReadOnly && (
              <div className="relative flex items-center flex-shrink-0 ml-auto">
                <IconButton
                  onClick={openModal}
                  className={getSearchActionClassName(true)}
                  tooltip={t("table.tooltips.search")}
                  tooltipPosition="top"
                  tabIndex={NOT_TABBABLE}
                  data-testid={`MultiRecordSelectorOpen__${field.id}`}>
                  <SearchIcon className="w-5 h-5 fill-current" data-testid={`SearchIcon__${field.id}`} />
                </IconButton>
              </div>
            )}
          </div>
        </div>
      </div>
      {isModalOpen && (
        <SelectorModal
          field={field}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSelect={() => undefined}
          multiSelect
          initialSelectedIds={initialSelectedIds}
          initialSelectedIdentifiersById={initialSelectedIdentifiersById}
          onMultiSelect={handleConfirm}
          data-testid={"SelectorModal__" + field.id}
        />
      )}
    </>
  );
};

export { MultiRecordSelector };
export default MultiRecordSelector;
