import {
  MAX_RELATIVE_QUANTITY,
  MIN_RELATIVE_QUANTITY,
  optionNeedsQuantity,
  RELATIVE_OPTIONS,
  type RelativeDate,
  type RelativeOption,
} from "@workspaceui/api-client/src/utils/relative-date";
import { useEffect, useRef, useState } from "react";
import { formatRelativeLabel, isRelativeIncomplete } from "./dateFilterSelection";

interface RelativeDateSelectProps {
  /** Name of the end this chooses for ("From", "To", "Date"), used in the names read by a screen reader. */
  label: string;
  relative: RelativeDate | null;
  onChange: (relative: RelativeDate | null) => void;
  t: (key: string) => string;
}

const FIELD_CLASS =
  "rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-700 shadow-sm focus:border-blue-500 focus:outline-none";

const quantityToText = (relative: RelativeDate | null): string =>
  relative?.quantity === undefined ? "" : String(relative.quantity);

/**
 * List of the relative dates of Classic ("Today", "N days ago"...) for one end of a date filter. The options with "N"
 * show a field for the quantity, a whole number from 0 to 1000, and say so when it is not one. It is a native list
 * and a native number field, so it works with the keyboard alone.
 */
const RelativeDateSelect = ({ label, relative, onChange, t }: RelativeDateSelectProps) => {
  const [quantityText, setQuantityText] = useState(quantityToText(relative));
  const quantityRef = useRef<HTMLInputElement>(null);
  const focusQuantityRef = useRef(false);
  const needsQuantity = relative ? optionNeedsQuantity(relative.option) : false;
  const incomplete = isRelativeIncomplete(relative);

  // The quantity of an applied filter, or one that the window brings back, is shown in its field
  useEffect(() => {
    const quantity = relative?.quantity;
    setQuantityText((text) => (quantity === undefined || Number(text) !== quantity ? quantityToText(relative) : text));
  }, [relative]);

  useEffect(() => {
    if (focusQuantityRef.current && needsQuantity) {
      focusQuantityRef.current = false;
      quantityRef.current?.focus();
    }
  }, [needsQuantity]);

  const handleOptionChange = (value: string) => {
    if (!value) {
      onChange(null);
      return;
    }
    const option = value as RelativeOption;
    if (optionNeedsQuantity(option)) {
      focusQuantityRef.current = true;
      onChange({ option, quantity: relative?.quantity });
      return;
    }
    onChange({ option });
  };

  const handleQuantityChange = (text: string) => {
    setQuantityText(text);
    if (!relative) return;
    const quantity = text.trim() === "" ? undefined : Number(text);
    onChange({ option: relative.option, quantity: Number.isNaN(quantity) ? undefined : quantity });
  };

  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <select
          value={relative?.option ?? ""}
          onChange={(e) => handleOptionChange(e.target.value)}
          aria-label={`${label}: ${t("dateModal.relativeDate")}`}
          data-testid={`DateRangeModal__relative-${label}`}
          className={`min-w-0 flex-1 ${FIELD_CLASS}`}>
          <option value="">{t("dateModal.fixedDate")}</option>
          {RELATIVE_OPTIONS.map(({ id }) => (
            <option key={id} value={id}>
              {formatRelativeLabel({ option: id }, t, "N")}
            </option>
          ))}
        </select>
        {needsQuantity && (
          <input
            ref={quantityRef}
            type="number"
            inputMode="numeric"
            min={MIN_RELATIVE_QUANTITY}
            max={MAX_RELATIVE_QUANTITY}
            step={1}
            value={quantityText}
            onChange={(e) => handleQuantityChange(e.target.value)}
            aria-label={`${label}: ${t("dateModal.quantity")}`}
            aria-invalid={incomplete}
            data-testid={`DateRangeModal__quantity-${label}`}
            className={`w-20 ${FIELD_CLASS} ${incomplete ? "border-red-500" : ""}`}
          />
        )}
      </div>
      {incomplete && (
        <span role="alert" className="mt-1 block text-xs font-normal normal-case tracking-normal text-red-600">
          {t("dateModal.invalidQuantity")}
        </span>
      )}
    </div>
  );
};

export default RelativeDateSelect;
