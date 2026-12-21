/**
 * Test data catalog.
 *
 * Records a spec creates must not collide with the ones a previous run left in the database:
 * locally the database is reused, and `--repeat-each` runs a spec several times against the
 * same database. Every key or name a spec creates goes through {@link uniqueValue}.
 */

/** Workers run in parallel and may start in the same millisecond, so the worker index is part of the id. */
const MAX_WORKERS = 100;
const WORKER_INDEX = Number(process.env.TEST_WORKER_INDEX ?? 0) % MAX_WORKERS;

/** Identifies this run and worker; combined with a counter it makes every generated value unique. */
const RUN_ID = (Date.now() * MAX_WORKERS + WORKER_INDEX).toString(36);
let sequence = 0;

/**
 * Returns `base` with a suffix that is unique across runs and calls, e.g. `60d/10-2xk4m8q1za1`.
 * Keep `base` short: the suffix adds about 12 characters and search keys are usually limited to 40.
 * @param base - readable prefix that identifies the record in screenshots and traces.
 */
export function uniqueValue(base: string): string {
  sequence += 1;
  return `${base}-${RUN_ID}${sequence.toString(36)}`;
}

/** A record of the QA_Testing sample data: `id` feeds `OptionItem__<id>`, `name` is its display text. */
export interface SampleRecord {
  readonly id: string;
  readonly name: string;
}

/**
 * Records of the QA_Testing sample data the specs rely on. They exist in every freshly
 * installed database (`referencedata/sampledata/QA_Testing`); use them instead of inline ids.
 */
export const BUSINESS_PARTNER = {
  VENDOR_A: { id: "4028E6C72959682B01295F40BDDF02E3", name: "Vendor A" },
  VENDOR_B: { id: "4028E6C72959682B01295F40C2A202E7", name: "Vendor B" },
  CUSTOMER_A: { id: "4028E6C72959682B01295F40C3CB02EC", name: "Customer A" },
  /** Vendor of the sample goods receipt `SAMPLE_DOCUMENT.GOODS_RECEIPT_COMPLETED`. */
  VENDOR_SPORTS: { id: "5D452A19885D492A8A0F7DD4A609AD79", name: "Vendor sports" },
  CUSTOMER_BARCELONA: { id: "4028E6C72959682B01295F40CFE1031B", name: "Customer Barcelona" },
  /** No pending invoices or orders: a payment received from it is left as credit, touching no document. */
  CUSTOMER_GERMANY: { id: "4028E6C72959682B01295F40CF060317", name: "Customer Germany" },
  EMPLOYEE_A: { id: "4028E6C72959682B01295F40C5CF02F5", name: "Employee A" },
} as const satisfies Record<string, SampleRecord>;

export const PRODUCT = {
  RAW_MATERIAL_A: { id: "4028E6C72959682B01295ADC1AD40222", name: "Raw material A" },
  RAW_MATERIAL_B: { id: "4028E6C72959682B01295ADC1B800224", name: "Raw material B" },
  FINAL_GOOD_A: { id: "4028E6C72959682B01295ADC1D07022A", name: "Final good A" },
  DISTRIBUTION_GOOD_A: { id: "4028E6C72959682B01295ADC2340023D", name: "Spain-Distribution good A" },
  /** Average costing open until 12/31/9999 with sample transactions; specs only read it. */
  LAPTOP: { id: "901CAFF074954746970719E6A2910638", name: "Laptop" },
  /** Service linked to products and price rule based, with three product categories; specs only read it. */
  WARRANTY: { id: "D67EF9E66FF447E88176DF0C054A9D3F", name: "Warranty" },
  /** Returnable stocked product with no stock nor documents: the return specs receive and ship their own units. */
  VOLLEY_BALL: { id: "D0856C76130B4746A68D40397A62CA74", name: "Volley Ball" },
} as const satisfies Record<string, SampleRecord>;

/** C_BPartner_Location_ID of sample business partners, for documents a spec creates through the `api` fixture. */
export const PARTNER_ADDRESS = {
  VENDOR_B: "4028E6C72959682B01295F40C30002E9",
} as const;

export const PAYMENT_METHOD = {
  SPAIN_1: { id: "42E87E97974E4B35849A430B8F6F2884", name: "1 (Spain)" },
  SPAIN_4: { id: "BC79E3E914CF471C91AE183FC5311BE7", name: "4 (Spain)" },
} as const satisfies Record<string, SampleRecord>;

/** Discount/promotion types (M_Offer_Type) of the core. */
export const OFFER_TYPE = {
  PRICE_ADJUSTMENT: { id: "5D4BAF6BB86D4D2C9ED3D5A6FC051579", name: "Price Adjustment" },
} as const satisfies Record<string, SampleRecord>;

/** Financial accounts of the sample data. */
export const FINANCIAL_ACCOUNT = {
  /** Bank account of Spain (EUR) with the "Standard" matching algorithm; only FINe changes its statements. */
  SPAIN_BANK: { id: "0D0000E0A27040E383D5B03755249B61", name: "Spain Bank" },
  /** Account of USA (EUR) with sample reconciliations of July 2011; specs only read it. */
  ACCOUNTING_DOCUMENTS_EURO: { id: "FF808081328278B50132828AC43D003F", name: "Accounting Documents EURO" },
  /** Account of USA (USD) with 18 sample transactions of one date (lines 10–180); specs only read it. */
  ACCOUNTING_DOCUMENTS_DOLLAR: { id: "FF808081328278B50132828C8AC70058", name: "Accounting Documents DOLLAR" },
} as const satisfies Record<string, SampleRecord>;

/** FIN_Matching_Algorithm_ID: Match Statement shows only in accounts that have one. */
export const MATCHING_ALGORITHM_ID = {
  STANDARD: "FF8080812C2ABFC6012C2B65265E00C9",
} as const;

/** G/L items of the sample data. */
export const GL_ITEM = {
  SALARIES: { id: "9325117728F843FE9F77A67886C99541", name: "Salaries" },
} as const satisfies Record<string, SampleRecord>;

/** C_Currency_ID of the currencies of the sample data. */
export const CURRENCY_ID = {
  EUR: "102",
} as const;

export const DOCUMENT_TYPE = {
  STANDARD_ORDER: { id: "FF8080812C2ABFC6012C2B3BDF4D005A", name: "Standard Order" },
  BANK_STATEMENT_FILE: { id: "FF8080812C2ABFC6012C2B6528F100D2", name: "Bank Statement File" },
  AR_RECEIPT: { id: "FF8080812C2ABFC6012C2B3BE4970093", name: "AR Receipt" },
} as const satisfies Record<string, SampleRecord>;

export const ROLE = {
  QA_TESTING_ADMIN: { id: "4028E6C72959682B01295A071429011E", name: "QA Testing Admin" },
  /** Role of the System client: the only one with access to the windows of the Application Dictionary and OpenAPI. */
  SYSTEM_ADMINISTRATOR: { id: "0", name: "System Administrator" },
  QA_TESTING_SALES_ADMIN: { id: "FA057013C10148828D2430F66F42EF1A", name: "QA Testing Sales Admin" },
  /** Core sample data (F&B International Group): a second client role of the user, with eight organizations. */
  FB_INTERNATIONAL_GROUP_ADMIN: { id: "42D0EEB1C66F497A90DD526DC597E6F0", name: "F&B International Group Admin" },
} as const satisfies Record<string, SampleRecord>;

/** List values of process parameters (AD_Ref_List). */
export const LIST_VALUE = {
  PROCESS_MADE_PAYMENTS: { id: "DDCDE32A9FC046E694D5074144DD6AFF", name: "Process Made Payment(s)" },
  PROCESS_RECEIVED_PAYMENTS: { id: "7AC4F4FF644247B7BD320BBF67C4F066", name: "Process Received Payment(s)" },
} as const satisfies Record<string, SampleRecord>;

/** Process definitions (OBUIAPP_Process_ID) whose definition a spec overrides. */
export const PROCESS = {
  ADD_PAYMENT: "9BED7889E1034FE68BD85D5D16857320",
  /** "Process Invoices" of com.smf.jobs.defaults: multi-record, answers with one combined result. */
  PROCESS_INVOICES: "272C8D38EF3245BF882E623CE92AB4E7",
  /** Manual (client-side JS) process of the core: its classic handler is `OB.OpenClose.openClose`. */
  OPEN_CLOSE_PERIODS: "A832A5DA28FB4BB391BDE883E928DFC5",
} as const;

/**
 * OBUIAPP_Parameter_ID of process parameters the specs reach by id (`IconButton__<id>`), as
 * `FIELD` does for window fields.
 */
export const PROCESS_PARAMETER = {
  /** Payment of Add Transaction: a selector with a search popup and a "+" that opens Add Payment. */
  ADD_TRANSACTION_PAYMENT: "6F1DACE3F9744318948C5A0154FAFEF2",
  /** Business Partner of Add Transaction: a selector with a search popup. */
  ADD_TRANSACTION_BUSINESS_PARTNER: "D58EE6F45C72436DB613C79F5FE8A37C",
  /** Payment Method of Add Payment: picking the business partner sets it, and the documents are filtered by it. */
  ADD_PAYMENT_PAYMENT_METHOD: "838EF92641044D038600E4C1B6F1C4CB",
} as const;

/**
 * Documents of the sample data a spec only reads, by document number. Each one stays in the
 * state described in every freshly installed database: no spec processes it.
 */
export const SAMPLE_DOCUMENT = {
  /** Sales invoice of Customer A, organization Spain, payment method "1 (Spain)", 4290.00 pending. */
  SALES_INVOICE_PENDING: "I/25",
  /** Posted sales invoice of Customer A, organization Spain, with six accounting entries; specs only read it. */
  SALES_INVOICE_POSTED: "I/26",
  /** Sales invoice of Customer B, organization Spain, 258.50 pending; no spec pays it. */
  SALES_INVOICE_PENDING_CUSTOMER_B: "I/27",
  /** Paid purchase invoice of Vendor A, organization Spain, one line: specs copy its header and line, never process it. */
  PURCHASE_INVOICE_PAID: "10000016",
  /** Accounting period of the sample calendar (Open/Close Period Control). */
  PERIOD_JAN_2011: "Jan-11",
  /** Reconciliation of "Accounting Documents EURO" (July 2011); Reconciliation Details prints it as a PDF. */
  RECONCILIATION_JUL_2011: "1000047",
  /** Sales order in Draft with four lines; specs clone it instead of changing it. */
  SALES_ORDER_DRAFT_WITH_LINES: "50014",
  /** Sales order in Draft with six lines (one of them "Transportation"). */
  SALES_ORDER_DRAFT_WITH_MORE_LINES: "50013",
  /** Sales order in Draft (two lines). */
  SALES_ORDER_DRAFT: "50015",
  /** Booked (Completed) sales order. */
  SALES_ORDER_COMPLETED: "50017",
  /** Completed goods receipt of Vendor sports, Spain warehouse: specs copy its header, never process it. */
  GOODS_RECEIPT_COMPLETED: "10000002",
  /** Completed goods shipment of Customer A, Spain warehouse: specs copy its header, never process it. */
  GOODS_SHIPMENT_COMPLETED: "500006",
} as const;

/** Sample orders a spec opens by id (deep links); the document number is in `SAMPLE_DOCUMENT`. */
export const SAMPLE_ORDER = {
  /** Booked sales order 50017 (`SAMPLE_DOCUMENT.SALES_ORDER_COMPLETED`). */
  COMPLETED: { id: "F1AAB8C608AA434C9FC7FC1D685BA016", name: "50017" },
} as const satisfies Record<string, SampleRecord>;

/** Sample stock movements (Goods Transaction) a spec only reads. */
export const GOODS_TRANSACTION = {
  /** Receipt of one Laptop, 2011-02-03. */
  LAPTOP_RECEIPT: { id: "058CB613C8D5418D886201CDEDCEF0C4", name: "Laptop" },
} as const satisfies Record<string, SampleRecord>;

export const ORGANIZATION = {
  SPAIN: "Spain",
} as const;

/** AD_User_ID of the user the suite logs in with (`admin`). */
export const USER_ID = {
  ADMIN: "100",
} as const;

/** AD_Org_ID of the sample organizations, for records the `api` fixture creates. */
export const ORGANIZATION_ID = {
  ALL: "0",
  /** Parent of Spain and USA. */
  MAIN: "43D590B4814049C6B85C6545E8264E37",
  SPAIN: "357947E87C284935AD1D783CF6F099A1",
  USA: "5EFF95EB540740A3B10510D9814EFAD5",
} as const;

/** C_UOM_ID of the units of measure of the sample products. */
export const UOM_ID = {
  UNIT: "100",
} as const;

/** A storage bin (locator): `id` is the M_Locator_ID, `value` its search key. */
export interface StorageBin {
  readonly id: string;
  readonly value: string;
}

/** Storage bins of the sample data. */
export const LOCATOR = {
  /** Spain warehouse (organization Spain). */
  L01: { id: "193476BDD14E4A11B651B4E3E8D767C8", value: "L01" },
  /** Return bin of the Spain warehouse, where a customer return is received. */
  RETURN_BIN: { id: "67C3E9C2ADF74AC7A48C0F94CE571AB9", value: "Return bin" },
} as const satisfies Record<string, StorageBin>;

/**
 * AD_Field_ID of the fields the specs reach by id (`TextInput__<id>`, `ChevronDown__<id>`), used
 * where a label repeats on screen, e.g. a line quantity while the header is shown.
 */
export const FIELD = {
  /** Country of the Account tab of Financial Account: a TableDir dropdown over every country, several pages. */
  FINANCIAL_ACCOUNT_COUNTRY: "7D67679A64CE40F382DB52C750B3031A",
  SALES_ORDER_LINE_QUANTITY: "1130",
  /** Characteristic Description of the Product header (one line per characteristic in the form). */
  PRODUCT_CHARACTERISTIC_DESCRIPTION: "DA77D45513848AC2E040007F010002E3",
  /** Net Unit Price of the Sales Order lines. */
  SALES_ORDER_LINE_NET_UNIT_PRICE: "1138",
  /** Description of the Sales Order header: a multi-line text field (reference Text). */
  SALES_ORDER_DESCRIPTION: "1086",
  /** "Add Payment" process button of the Sales Invoice header (multi-record process definition). */
  SALES_INVOICE_ADD_PAYMENT: "AD7C15BA367642AFB471EFAFD768FB2D",
  /** Modify Payment Plan of APRM in the Payment Plan tab of Sales Invoice: hidden in the dictionary of the core. */
  SALES_INVOICE_MODIFY_PAYMENT_PLAN: "E5A4BB2A588B41438DE7789A9172F5C7",
  /** "Process Invoices" button of the Sales Invoice header (classic APRM process, one record). */
  SALES_INVOICE_PROCESS_INVOICES: "8B59A07EB4C2475AE040007F010031CA",
  SALES_INVOICE_LINE_PRODUCT: "2996",
  SALES_INVOICE_LINE_QUANTITY: "2999",
  PURCHASE_ORDER_LINE_QUANTITY: "3389",
  PURCHASE_INVOICE_LINE_PRODUCT: "3371",
  PURCHASE_INVOICE_LINE_QUANTITY: "3374",
  PURCHASE_INVOICE_PAYMENT_METHOD: "830698140BCD4AC3E040007F01000289",
  PAYMENT_IN_RECEIVED_FROM: "7C541AC0C75CFDD7E040007F01016B4D",
  FINANCIAL_ACCOUNT_TRANSACTION_TYPE: "7019E1AFE07B44309AE2F0C6629C1251",
  /** Payment of a transaction: a selector with a search popup and a "+" that opens Add Payment. */
  FINANCIAL_ACCOUNT_TRANSACTION_PAYMENT: "74928A07F7C54A7D8247E1F6C43FCA30",
  /** Business Partner of a sales order: the most common selector with a search popup. */
  SALES_ORDER_BUSINESS_PARTNER: "1573",
  LANDED_COST_AMOUNT: "0056819E516C679FE050007F01000569",
  LANDED_COST_RECEIPT_GOODS_RECEIPT: "00E613F204372E40E050007F01002A87",
  GOODS_RECEIPT_LINE_ATTRIBUTE_SET_VALUE: "6536",
} as const;
