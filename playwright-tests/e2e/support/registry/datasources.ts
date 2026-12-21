import { TABS, WINDOW_IDS } from "./windows";

/**
 * Datasources the `api` fixture writes to: the entity of a tab and the window/tab ids its
 * datasource request carries (the backend applies the tab's rules to the write).
 */
export interface DatasourceTarget {
  /** Entity name (`AD_Table.Name`), the last segment of `/api/datasource/<entity>`. */
  entity: string;
  /** AD_Window_ID of the window the tab belongs to. */
  windowId: string;
  /** AD_Tab_ID of the tab. */
  tabId: string;
}

export const DATASOURCE = {
  COUNTRY: {
    entity: "Country",
    windowId: WINDOW_IDS.COUNTRY_AND_REGION,
    tabId: TABS.COUNTRY,
  },
  BANK_STATEMENT: {
    entity: "FIN_BankStatement",
    windowId: WINDOW_IDS.FINANCIAL_ACCOUNT,
    tabId: TABS.FINANCIAL_ACCOUNT_BANK_STATEMENT,
  },
  BANK_STATEMENT_LINE: {
    entity: "FIN_BankStatementLine",
    windowId: WINDOW_IDS.FINANCIAL_ACCOUNT,
    tabId: TABS.FINANCIAL_ACCOUNT_BANK_STATEMENT_LINE,
  },
  FINANCIAL_ACCOUNT: {
    entity: "FIN_Financial_Account",
    windowId: WINDOW_IDS.FINANCIAL_ACCOUNT,
    tabId: TABS.FINANCIAL_ACCOUNT_ACCOUNT,
  },
  FINANCIAL_ACCOUNT_TRANSACTION: {
    entity: "FIN_Finacc_Transaction",
    windowId: WINDOW_IDS.FINANCIAL_ACCOUNT,
    tabId: TABS.FINANCIAL_ACCOUNT_TRANSACTION,
  },
  BUSINESS_PARTNER: { entity: "BusinessPartner", windowId: WINDOW_IDS.BUSINESS_PARTNER, tabId: "220" },
  RECONCILIATION: {
    entity: "FIN_Reconciliation",
    windowId: WINDOW_IDS.FINANCIAL_ACCOUNT,
    tabId: TABS.FINANCIAL_ACCOUNT_RECONCILIATION,
  },
  BUSINESS_PARTNER_CATEGORY: { entity: "BusinessPartnerCategory", windowId: "192", tabId: "322" },
  PREFERENCE: { entity: "ADPreference", windowId: "129", tabId: "156" },
  PRODUCT_CATEGORY: { entity: "ProductCategory", windowId: "144", tabId: "189" },
  COSTING_RULE: { entity: "CostingRule", windowId: WINDOW_IDS.COSTING_RULES, tabId: TABS.COSTING_RULE },
  /** An execution of a process (`AD_Process_Run`), what the Process Monitor window lists. */
  PROCESS_EXECUTION: {
    entity: "ProcessExecution",
    windowId: "EF3E837705944F4DBF398D683D36ACE0",
    tabId: "8E5972CF3664486D9D887BDEDA88627D",
  },
  SALES_ORDER: { entity: "Order", windowId: WINDOW_IDS.SALES_ORDER, tabId: TABS.SALES_ORDER_HEADER },
  PURCHASE_ORDER: { entity: "Order", windowId: "181", tabId: "294" },
  CONVERSION_RATE: {
    entity: "CurrencyConversionRate",
    windowId: WINDOW_IDS.CONVERSION_RATES,
    tabId: TABS.CONVERSION_RATE,
  },
  SALES_INVOICE: { entity: "Invoice", windowId: WINDOW_IDS.SALES_INVOICE, tabId: TABS.SALES_INVOICE_HEADER },
  PURCHASE_INVOICE: { entity: "Invoice", windowId: WINDOW_IDS.PURCHASE_INVOICE, tabId: TABS.PURCHASE_INVOICE_HEADER },
  PURCHASE_INVOICE_LINE: {
    entity: "InvoiceLine",
    windowId: WINDOW_IDS.PURCHASE_INVOICE,
    tabId: TABS.PURCHASE_INVOICE_LINES,
  },
  SALES_INVOICE_LINE: { entity: "InvoiceLine", windowId: WINDOW_IDS.SALES_INVOICE, tabId: TABS.SALES_INVOICE_LINES },
  PAYMENT_IN: { entity: "FIN_Payment", windowId: WINDOW_IDS.PAYMENT_IN, tabId: TABS.PAYMENT_IN_HEADER },
  SALES_INVOICE_PAYMENT_PLAN: {
    entity: "FIN_Payment_Schedule",
    windowId: WINDOW_IDS.SALES_INVOICE,
    tabId: TABS.SALES_INVOICE_PAYMENT_PLAN,
  },
  PRODUCT: { entity: "Product", windowId: WINDOW_IDS.PRODUCT, tabId: TABS.PRODUCT_HEADER },
  /** A value of a product characteristic, what the characteristics filter of the grid reads. */
  PRODUCT_CHARACTERISTIC_VALUE: {
    entity: "ProductCharacteristicValue",
    windowId: WINDOW_IDS.PRODUCT,
    tabId: TABS.PRODUCT_CHARACTERISTIC_VALUES,
  },
  /** A characteristic of a product (`M_Product_Ch`), which its characteristic description is built from. */
  PRODUCT_CHARACTERISTIC: {
    entity: "ProductCharacteristic",
    windowId: WINDOW_IDS.PRODUCT,
    tabId: TABS.PRODUCT_CHARACTERISTICS,
  },
  CHARACTERISTIC: {
    entity: "Characteristic",
    windowId: WINDOW_IDS.PRODUCT_CHARACTERISTIC,
    tabId: TABS.CHARACTERISTIC_HEADER,
  },
  GOODS_RECEIPT: {
    entity: "MaterialMgmtShipmentInOut",
    windowId: WINDOW_IDS.GOODS_RECEIPT,
    tabId: TABS.GOODS_RECEIPT_HEADER,
  },
  GOODS_RECEIPT_LINE: {
    entity: "MaterialMgmtShipmentInOutLine",
    windowId: WINDOW_IDS.GOODS_RECEIPT,
    tabId: TABS.GOODS_RECEIPT_LINES,
  },
  GOODS_SHIPMENT: {
    entity: "MaterialMgmtShipmentInOut",
    windowId: WINDOW_IDS.GOODS_SHIPMENT,
    tabId: TABS.GOODS_SHIPMENT_HEADER,
  },
  GOODS_SHIPMENT_LINE: {
    entity: "MaterialMgmtShipmentInOutLine",
    windowId: WINDOW_IDS.GOODS_SHIPMENT,
    tabId: TABS.GOODS_SHIPMENT_LINES,
  },
  RETURN_FROM_CUSTOMER: {
    entity: "Order",
    windowId: WINDOW_IDS.RETURN_FROM_CUSTOMER,
    tabId: TABS.RETURN_FROM_CUSTOMER_HEADER,
  },
  /** Lines of a customer return (`C_OrderLine`), what its Pick/Edit Lines process creates. */
  RETURN_FROM_CUSTOMER_LINE: {
    entity: "OrderLine",
    windowId: WINDOW_IDS.RETURN_FROM_CUSTOMER,
    tabId: TABS.RETURN_FROM_CUSTOMER_LINES,
  },
  RETURN_MATERIAL_RECEIPT: {
    entity: "MaterialMgmtShipmentInOut",
    windowId: WINDOW_IDS.RETURN_MATERIAL_RECEIPT,
    tabId: TABS.RETURN_MATERIAL_RECEIPT_HEADER,
  },
  RETURN_MATERIAL_RECEIPT_LINE: {
    entity: "MaterialMgmtShipmentInOutLine",
    windowId: WINDOW_IDS.RETURN_MATERIAL_RECEIPT,
    tabId: TABS.RETURN_MATERIAL_RECEIPT_LINES,
  },
  RETURN_TO_VENDOR_SHIPMENT: {
    entity: "MaterialMgmtShipmentInOut",
    windowId: WINDOW_IDS.RETURN_TO_VENDOR_SHIPMENT,
    tabId: TABS.RETURN_TO_VENDOR_SHIPMENT_HEADER,
  },
  RETURN_TO_VENDOR_SHIPMENT_LINE: {
    entity: "MaterialMgmtShipmentInOutLine",
    windowId: WINDOW_IDS.RETURN_TO_VENDOR_SHIPMENT,
    tabId: TABS.RETURN_TO_VENDOR_SHIPMENT_LINES,
  },
  CHARACTERISTIC_VALUE: {
    entity: "CharacteristicValue",
    windowId: WINDOW_IDS.PRODUCT_CHARACTERISTIC,
    tabId: TABS.CHARACTERISTIC_VALUE,
  },
} as const satisfies Record<string, DatasourceTarget>;
