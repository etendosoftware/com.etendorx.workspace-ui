/**
 * Window registry: how to reach every window the specs open from the sidebar.
 *
 * `menuId` is the AD_Menu_ID rendered as `data-testid="MenuTitle__<menuId>"`, a stable domain
 * id. `search` is the text typed in the sidebar search box to make the entry visible.
 * `landing` is what proves the window opened: its name in the breadcrumb (the default) or,
 * for list-only views without a form tab, the grid header.
 */
export type WindowLanding = "breadcrumb" | "grid";

export interface WindowEntry {
  /** Text typed in the sidebar search box. */
  search: string;
  /** AD_Menu_ID of the menu entry. */
  menuId: string;
  /** Breadcrumb text of the opened window. */
  breadcrumb: RegExp;
  /** UI state that proves the window opened. Defaults to "breadcrumb". */
  landing?: WindowLanding;
}

export const WINDOWS = {
  // ── Master data ──────────────────────────────────────────────────────────
  attributeSet: { search: "att", menuId: "353", breadcrumb: /Attribute Set/i },
  businessPartner: { search: "busi", menuId: "110", breadcrumb: /Business Partner/i },
  businessPartnerCategory: { search: "busine", menuId: "232", breadcrumb: /Business Partner Category/i },
  client: { search: "client", menuId: "148", breadcrumb: /Client/i },
  invoiceSchedule: { search: "invoi", menuId: "133", breadcrumb: /Invoice Schedule/i },
  paymentTerm: { search: "paym", menuId: "127", breadcrumb: /Payment Term/i },
  priceList: { search: "price", menuId: "132", breadcrumb: /Price List/i },
  priceListSchema: { search: "price", menuId: "310", breadcrumb: /Price List Schema/i },
  product: { search: "produ", menuId: "126", breadcrumb: /Product/i },
  productCategory: { search: "produc", menuId: "130", breadcrumb: /Product Category/i },
  taxCategory: { search: "tax", menuId: "124", breadcrumb: /Tax Category/i },
  title: { search: "title", menuId: "190", breadcrumb: /Title/i },
  unitOfMeasure: { search: "unit", menuId: "107", breadcrumb: /Unit of Measure/i },
  user: { search: "us", menuId: "147", breadcrumb: /User/i },

  // ── Sales ────────────────────────────────────────────────────────────────
  salesOrder: { search: "sales", menuId: "129", breadcrumb: /Sales Order/i },
  goodsShipment: { search: "goods S", menuId: "180", breadcrumb: /Goods Shipment/i },
  returnFromCustomer: {
    search: "return from",
    menuId: "FF8080813302598D0133026072770003",
    breadcrumb: /Return from Customer/i,
  },
  returnMaterialReceipt: {
    search: "return mat",
    menuId: "53C26F9057764F6DA861E00B14758E53",
    breadcrumb: /Return Material Receipt/i,
  },
  goodsTransaction: { search: "goods t", menuId: "292", breadcrumb: /Goods Transaction/i },
  salesInvoice: { search: "sales i", menuId: "178", breadcrumb: /Sales Invoice/i },

  // ── Procurement ──────────────────────────────────────────────────────────
  purchaseOrder: { search: "purcha", menuId: "205", breadcrumb: /Purchase Order/i },
  goodsReceipt: { search: "goods r", menuId: "204", breadcrumb: /Goods Receipt/i },
  returnToVendor: {
    search: "return to vendor",
    menuId: "F5C274DEAE9048DCAD48473D2F622CEC",
    breadcrumb: /Return to Vendor/i,
  },
  returnToVendorShipment: {
    search: "return to vendor s",
    menuId: "A5A76D4C0D084A80AFB9A2A8F4A0A8AE",
    breadcrumb: /Return to Vendor Shipment/i,
  },
  stockReservation: {
    search: "stock res",
    menuId: "383A3256E1CD4839A8AE36B3077FF071",
    breadcrumb: /Stock Reservation/i,
  },
  purchaseInvoice: { search: "purcha", menuId: "206", breadcrumb: /Purchase Invoice/i },
  requisition: { search: "requi", menuId: "800216", breadcrumb: /Requisition/i },
  manageRequisitions: { search: "requi", menuId: "1004400000", breadcrumb: /Manage Requisitions/i, landing: "grid" },
  landedCost: { search: "lande", menuId: "D0EB635DAB004B16B636122FEA516898", breadcrumb: /Landed Cost/i },

  // ── Application Dictionary / OpenAPI (System Administrator only) ─────────
  openApiFlows: {
    search: "OpenAPI",
    menuId: "BCFBE850D42148D1BD1E7003206AC275",
    breadcrumb: /OpenAPI Flows/i,
    landing: "grid",
  },

  // ── Pricing ──────────────────────────────────────────────────────────────
  discountsAndPromotions: { search: "discoun", menuId: "800117", breadcrumb: /Discounts and Promotions/i },

  // ── Financial ────────────────────────────────────────────────────────────
  paymentIn: { search: "payment", menuId: "DB84EB9507F34D9B802DDA0B1041B602", breadcrumb: /Payment In/i },
  paymentOut: { search: "payment", menuId: "C3BEE7BF3F5B44C3A24D24E3DC4870EC", breadcrumb: /Payment Out/i },
  paymentProposal: {
    search: "payment prop",
    menuId: "125E6EAD650841F69E2601C78F558AA1",
    breadcrumb: /Payment Proposal/i,
  },
  financialAccount: { search: "finan", menuId: "65C70CA5BB3A4F67B6B456C90F907917", breadcrumb: /Financial Account/i },

  // ── Financial setup ──────────────────────────────────────────────────────
  periodControl: {
    search: "open/close",
    menuId: "75B726735EA7497C9DB06E35B1CBFD86",
    breadcrumb: /Open\/Close Period Control/i,
    landing: "grid",
  },
  /** Chart of accounts: the Element Value tab can show the accounts of an element as a tree. */
  accountTree: { search: "account t", menuId: "105", breadcrumb: /Account Tree/i },
  /** Costing rules of the organizations; a rule not validated yet offers the "Validate Costing Rule" process. */
  costingRules: { search: "costing r", menuId: "A519EEB1C1994CCF8208E5B73B5A04C6", breadcrumb: /Costing Rules/i },

  // ── General setup ────────────────────────────────────────────────────────
  currency: { search: "currency", menuId: "102", breadcrumb: /Currency/i },
  /** Conversion rates of every currency: a maintenance window (no implicit filter) with sample rates dated 2009–2015. */
  conversionRates: { search: "conversion", menuId: "103", breadcrumb: /Conversion Rates/i },
  countryAndRegion: { search: "country", menuId: "109", breadcrumb: /Country and Region/i },
  /** Organizations of the client: the tab can show them as a tree. */
  organization: { search: "organization", menuId: "149", breadcrumb: /Organization/i },
  processRequest: {
    search: "Process",
    menuId: "BE86736DF4AB4568A316A3922E6D6B7B",
    breadcrumb: /Process Request/i,
    landing: "grid",
  },
} as const satisfies Record<string, WindowEntry>;

export type WindowKey = keyof typeof WINDOWS;

/** AD_Window_ID of the windows whose metadata a spec intercepts (`support/processOverrides.ts`). */
export const WINDOW_IDS = {
  FINANCIAL_ACCOUNT: "94EAA455D2644E04AB25D93BE5157B6D",
  PAYMENT_IN: "E547CE89D4C04429B6340FFA44E70716",
  PRODUCT: "140",
  PRODUCT_CHARACTERISTIC: "6FAD464D6C5C487F956B49E8B5EFC761",
  /** Query window (read-only tab) with the sample stock movements. */
  GOODS_TRANSACTION: "223",
  BUSINESS_PARTNER: "123",
  PERIOD_CONTROL: "E66E701CCBA14B8BA480CBDE37C50D7A",
  COUNTRY_AND_REGION: "122",
  SALES_ORDER: "143",
  SALES_INVOICE: "167",
  PURCHASE_INVOICE: "183",
  /** Opened by no other regression spec: its window preferences reach no one else. */
  TAX_CATEGORY: "138",
  UNIT_OF_MEASURE: "120",
  ORGANIZATION: "110",
  CURRENCY: "115",
  CONVERSION_RATES: "116",
  GOODS_RECEIPT: "184",
  GOODS_SHIPMENT: "169",
  RETURN_FROM_CUSTOMER: "FF808081330213E60133021822E40007",
  RETURN_MATERIAL_RECEIPT: "123271B9AD60469BAE8A924841456B63",
  RETURN_TO_VENDOR_SHIPMENT: "273673D2ED914C399A6C51DB758BE0F9",
  COSTING_RULES: "3E945A9102144C16BD211D211089C2DF",
} as const;

/**
 * AD_Tab_ID of the tabs the specs scope their toolbar to (`toolbar.inTab`), where a header and
 * a child tab are on screen at once.
 */
export const TABS = {
  SALES_ORDER_HEADER: "186",
  PURCHASE_ORDER_HEADER: "294",
  SALES_ORDER_LINES: "187",
  PURCHASE_INVOICE_HEADER: "290",
  PURCHASE_INVOICE_LINES: "291",
  SALES_INVOICE_HEADER: "263",
  SALES_INVOICE_LINES: "270",
  SALES_INVOICE_PAYMENT_PLAN: "60825C9E68644DBC9C530DDCABE05A6E",
  SALES_INVOICE_PAYMENT_DETAILS: "F6C2283A21314407BBBB23FF14B85ED4",
  FINANCIAL_ACCOUNT_ACCOUNT: "2845D761A8394468BD3BA4710AA888D4",
  FINANCIAL_ACCOUNT_TRANSACTION: "23691259D1BD4496BCC5F32645BCA4B9",
  FINANCIAL_ACCOUNT_BANK_STATEMENT: "C56E698100314ABBBBD3A89626CA551C",
  FINANCIAL_ACCOUNT_BANK_STATEMENT_LINE: "7F5E8E4C55914138A358F5087B532B59",
  FINANCIAL_ACCOUNT_RECONCILIATION: "FF8080813320657F0133209DE21B0042",
  PROCESS_REQUEST_MONITOR: "A22C68A803DA43D3AE1FFD51BBA3234A",
  PAYMENT_IN_HEADER: "C4B6506838E14A349D6717D6856F1B56",
  PRODUCT_HEADER: "180",
  PRODUCT_PRICE: "183",
  PRODUCT_CHARACTERISTIC_VALUES: "A43B5CFC17754AED86B9E57F71460C4E",
  PRODUCT_CHARACTERISTICS: "769BB4BF6B0B4C39AD28E9A00D260F33",
  CHARACTERISTIC_HEADER: "A661A0A05DCD4650BCB14B010C87F0AA",
  /** Values of a characteristic, a tree (`ADTree`) where groups hold values. */
  CHARACTERISTIC_VALUE: "367D9DF685DA42A38CAE641D30A0BEBF",
  PRODUCT_COSTING: "800057",
  PRODUCT_AVERAGE_COST_TRANSACTIONS: "9175CE3AFD764112BDB6E0647EB67FDF",
  PRODUCT_TRANSACTIONS: "289",
  GOODS_RECEIPT_HEADER: "296",
  GOODS_RECEIPT_LINES: "297",
  GOODS_SHIPMENT_HEADER: "257",
  GOODS_SHIPMENT_LINES: "258",
  COSTING_RULE: "6868B706DA8340158DE353A6C252A564",
  RETURN_FROM_CUSTOMER_HEADER: "AF4090093CFF1431E040007F010048A5",
  RETURN_FROM_CUSTOMER_LINES: "AF4090093D471431E040007F010048A5",
  RETURN_MATERIAL_RECEIPT_HEADER: "30576C6ABD12419F9D19D497216FC9B8",
  RETURN_MATERIAL_RECEIPT_LINES: "CF6D6C7B85EB473CB88E757E14D1D022",
  RETURN_TO_VENDOR_SHIPMENT_HEADER: "728DBD16A1F14A4D82335E37BA433E33",
  RETURN_TO_VENDOR_SHIPMENT_LINES: "C9BD6AF9E06F4BE4B4799D09965481DC",
  /** Order Invoices grid of the Add Payment process (Pick and Execute window "Order Invoice P&E"). */
  ADD_PAYMENT_ORDER_INVOICES: "BE20AB937FC64221A86E93ECA0DF1C1D",
  SALES_INVOICE_ACCOUNTING: "A399D7976DD74832A0D56586E46D149A",
  BUSINESS_PARTNER_CUSTOMER: "223",
  /** The only tab of Goods Transaction, read-only (UI pattern RO). */
  GOODS_TRANSACTION: "384",
  /** Root tab of Country and Region: the core countries, more than one page of the grid. */
  COUNTRY: "135",
  /** Region tab of Country and Region: its display logic reads `@HasRegion@`. */
  COUNTRY_REGION: "136",
  /** Accounts of an element in Account Tree, a tab that can show them as a tree. */
  ACCOUNT_TREE_ELEMENT_VALUE: "132",
  UNIT_OF_MEASURE: "133",
  /** Conversion rates of a currency, a child tab without display logic. */
  CURRENCY_CONVERSION_RATES: "127",
  /** Root tab of Conversion Rates: its "Valid From Date" column is a date filter. */
  CONVERSION_RATE: "198",
  /** Root tab of Organization, which can show the organizations as a tree. */
  ORGANIZATION: "143",
} as const;
