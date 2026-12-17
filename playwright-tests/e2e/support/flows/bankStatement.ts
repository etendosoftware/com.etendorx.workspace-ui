import { ApiData } from "../api/ApiData";
import type { App } from "../components";
import { CURRENCY_ID, DOCUMENT_TYPE, GL_ITEM } from "../registry/data";
import { DATASOURCE, type DatasourceTarget } from "../registry/datasources";
import { TABS } from "../registry/windows";

const ONE_DAY_MS = 86_400_000;
/** Value of the transaction type "BP Withdrawal". */
const BP_WITHDRAWAL = "BPW";
const PROCESS = "Process";
const REACTIVATE = "Reactivate";
const STATEMENTS_TAB = "Imported Bank Statements";

/**
 * A bank statement line and a transaction that matches it: same G/L item, date and amount. A pair
 * `withoutGLItem` is a line alone, with no G/L item, so Add Transaction offers its Payment field.
 */
export interface MatchPair {
  reference: string;
  amount: number;
  withoutGLItem?: boolean;
}

/** The account of a statement; its records are created in `organizationId`. */
export interface StatementAccount {
  id: string;
  organizationId: string;
}

/** Day after `isoDate` ("2026-10-23" → "2026-10-24"). */
function nextDay(isoDate: string): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + ONE_DAY_MS).toISOString().slice(0, 10);
}

/**
 * Date of the new statement lines. Classic only processes a statement whose lines are later than
 * every line of the processed statements of the account: the day after the last one, or today.
 */
async function nextStatementDate(api: ApiData, accountId: string): Promise<string> {
  const [last] = await api.fetch(DATASOURCE.BANK_STATEMENT_LINE, {
    criteria: [
      { fieldName: "bankStatement.account.id", operator: "equals", value: accountId },
      { fieldName: "bankStatement.processed", operator: "equals", value: true },
    ],
    sortBy: "-transactionDate",
    limit: 1,
  });
  const today = new Date().toISOString().slice(0, 10);
  const after = last ? nextDay(String(last.transactionDate).slice(0, 10)) : today;
  return after > today ? after : today;
}

/**
 * Creates a processed statement of `account` with a line per pair, and a processed transaction per pair. The account
 * has to be open (`openAccount`).
 */
export async function createStatement(
  app: App,
  account: StatementAccount,
  statementName: string,
  pairs: MatchPair[]
): Promise<void> {
  const api = new ApiData(app.page);
  const date = await nextStatementDate(api, account.id);
  const statement = await api.add(DATASOURCE.BANK_STATEMENT, {
    organization: account.organizationId,
    account: account.id,
    documentType: DOCUMENT_TYPE.BANK_STATEMENT_FILE.id,
    documentNo: statementName,
    name: statementName,
    importdate: date,
    transactionDate: date,
  });
  for (const [index, pair] of pairs.entries()) {
    const shared = {
      organization: account.organizationId,
      transactionDate: date,
      ...(pair.withoutGLItem ? {} : { gLItem: GL_ITEM.SALARIES.id }),
    };
    await api.add(DATASOURCE.BANK_STATEMENT_LINE, {
      ...shared,
      bankStatement: statement.id,
      lineNo: (index + 1) * 10,
      referenceNo: pair.reference,
      dramount: pair.amount,
      cramount: 0,
    });
    if (pair.withoutGLItem) continue;
    await api.add(DATASOURCE.FINANCIAL_ACCOUNT_TRANSACTION, {
      ...shared,
      account: account.id,
      transactionType: BP_WITHDRAWAL,
      lineNo: (index + 1) * 10,
      dateAcct: date,
      currency: CURRENCY_ID.EUR,
      paymentAmount: pair.amount,
      depositAmount: 0,
      description: pair.reference,
    });
  }
  await runStatementProcess(app, statementName, PROCESS);
  for (const pair of pairs.filter((candidate) => !candidate.withoutGLItem)) {
    await runRecordProcess(app, {
      tabId: TABS.FINANCIAL_ACCOUNT_TRANSACTION,
      tabName: "Transaction",
      column: "Description",
      value: pair.reference,
      process: PROCESS,
    });
  }
}

/**
 * Deletes an account the spec created, with its statement `statementName` (if it got to be created, with no line
 * matched) and the draft reconciliation Match Statement adds when it opens.
 */
export async function removeStatementAccount(
  app: App,
  account: { id: string; name: string },
  statementName: string
): Promise<void> {
  const api = new ApiData(app.page);
  const [statement] = await api.fetch(DATASOURCE.BANK_STATEMENT, {
    criteria: [{ fieldName: "name", operator: "equals", value: statementName }],
  });
  if (statement?.processed) {
    await openAccount(app, account.name);
    await runStatementProcess(app, statementName, REACTIVATE);
  }
  await removeWhere(api, DATASOURCE.BANK_STATEMENT_LINE, "bankStatement.account.id", account.id);
  await removeWhere(api, DATASOURCE.BANK_STATEMENT, "account.id", account.id);
  await removeWhere(api, DATASOURCE.RECONCILIATION, "account.id", account.id);
  await api.remove(DATASOURCE.FINANCIAL_ACCOUNT, account.id);
}

/** Deletes the records of `target` whose `fieldName` is `value`. */
async function removeWhere(api: ApiData, target: DatasourceTarget, fieldName: string, value: string): Promise<void> {
  const records = await api.fetch(target, { criteria: [{ fieldName, operator: "equals", value }] });
  for (const record of records) {
    await api.remove(target, String(record.id));
  }
}

/** Runs a legacy process of a statement of the open account. */
async function runStatementProcess(app: App, statementName: string, process: string): Promise<void> {
  await runRecordProcess(app, {
    tabId: TABS.FINANCIAL_ACCOUNT_BANK_STATEMENT,
    tabName: STATEMENTS_TAB,
    column: "Name",
    value: statementName,
    process,
  });
}

/** A record of a child tab of the account, found by `value` in `column`, and the process to run on it. */
interface RecordProcess {
  tabId: string;
  tabName: string;
  column: string;
  value: string;
  process: string;
}

/** Runs a legacy process on a record of a child tab of the open account. */
async function runRecordProcess(app: App, { tabId, tabName, column, value, process }: RecordProcess): Promise<void> {
  await app.tabs.open(tabName);
  const tab = app.page.getByTestId(`Tab__${tabId}`);
  await app.grid.filter(column, value, tab);
  await app.grid.setRowSelected(app.grid.rowWithCell(value, tab), true);
  await app.toolbar.inTab(tabId).process(process);
  await app.processModal.waitForLegacy();
  await app.processModal.confirm();
  await app.processModal.expectSuccess();
  await app.processModal.finishLegacy();
}

/** Opens Financial Account and selects the account called `name`. */
export async function openAccount(app: App, name: string): Promise<void> {
  await app.sidebar.navigateTo("financialAccount");
  await app.grid.filter("Name", name);
  await app.grid.selectRow(name);
}
