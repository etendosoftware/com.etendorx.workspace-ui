import { useTranslation } from "@/hooks/useTranslation";
import type { Field } from "@workspaceui/api-client/src/api/types";
import { SelectSelector } from "./SelectSelector";
import { useMemo } from "react";
import { DATASOURCE_REFERENCE_CODES, PRODUCT_STOCK_VIEW_REFERENCE_IDS } from "@/utils/form/constants";

export const ProductStockModalSelector = ({
  field,
  isReadOnly,
}: {
  field: Field;
  isReadOnly: boolean;
}) => {
  const { t } = useTranslation();
  const isStockView =
    field.selector?.datasourceName === "ProductStockView" ||
    (PRODUCT_STOCK_VIEW_REFERENCE_IDS as readonly string[]).includes(field.column?.referenceSearchKey ?? "");

  const effectiveField = useMemo(() => {
    const datasourceName = isStockView ? "ProductStockView" : field.selector?.datasourceName || "ProductSimple";
    return {
      ...field,
      selector: {
        ...field.selector,
        datasourceName,
        _selectorDefinitionId: field.selector?._selectorDefinitionId || DATASOURCE_REFERENCE_CODES.FALLBACK_SELECTOR_ID,
        ...(isStockView
          ? {
              skipWarehouseFilter: "true",
              valueField: (field.selector?.valueField as string) || "product.id",
              displayField: (field.selector?.displayField as string) || "_identifier",
            }
          : {
              valueField: (field.selector?.valueField as string) || "id",
              displayField: (field.selector?.displayField as string) || "_identifier",
            }),
      },
    };
  }, [field, isStockView]);

  const columns = useMemo(
    () =>
      isStockView
        ? [
            { accessorKey: "_identifier", header: t("form.productStock.product") },
            { accessorKey: "storageBin", header: t("form.productStock.storageBin") },
            { accessorKey: "attributeSetValue", header: t("form.productStock.attributeSetValue") },
          ]
        : [
            { accessorKey: "searchKey", header: t("form.productStock.searchKey") },
            { accessorKey: "_identifier", header: t("form.productStock.product") },
            { accessorKey: "standardPrice", header: t("form.productStock.unitPrice") },
            { accessorKey: "netListPrice", header: t("form.productStock.listPrice") },
            { accessorKey: "uOM", header: t("form.productStock.uom") },
          ],
    [isStockView, t]
  );

  return (
    <SelectSelector
      field={effectiveField}
      isReadOnly={isReadOnly}
      columns={columns}
      data-testid={`SelectSelector__${field.id}`}
    />
  );
};

export default ProductStockModalSelector;
