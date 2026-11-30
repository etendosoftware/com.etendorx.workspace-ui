import { compileExpression } from "@/components/Form/FormView/selectors/BaseSelector";
import type { ProcessParameter } from "@workspaceui/api-client/src/api/types";
import { FIELD_REFERENCE_CODES } from "@/utils/form/constants";
import { logger } from "@/utils/logger";

// Matches SQL expression patterns like: @SQL=SELECT ... or plain SELECT ...
const SQL_EXPRESSION_RE = /^(@SQL=|SELECT\s)/i;

/**
 * Returns today's date as ISO string (YYYY-MM-DD).
 */
function todayISO(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Converts a Classic column name like C_BPartner_ID to its inp-prefixed form
 * used in the process payload (e.g. inpcBPartnerId).
 * Mirrors Classic's Sqlc.TransformaNombreColumna: strips underscores and
 * capitalises the first letter after each underscore, then lowercases the
 * first character of the whole result before prepending "inp".
 */
function columnNameToInpKey(columnName: string): string {
  const camel = columnName
    .split("_")
    .map((seg, i) => (i === 0 ? seg.toLowerCase() : seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase()))
    .join("");
  return `inp${camel}`;
}

// Single-token variable: @#VARNAME@ (session) or @COLUMN_NAME@ (parent record field).
// Group 1 captures the inner name, with the leading "#" kept for session variables.
const SINGLE_TOKEN_RE = /^@(#?[A-Za-z_]\w*)@$/;

/**
 * Resolves a session variable token like @#AD_Org_ID@ (the key already includes
 * the leading "#"). Looks it up in the context both with and without the "#".
 * Returns undefined when no non-blank value is found.
 */
function resolveSessionToken(key: string, context: Record<string, unknown>): unknown {
  const val = context[key] ?? context[key.slice(1)];
  return isBlank(val) ? undefined : val;
}

/**
 * Resolves a parent-record column token like @C_BPartner_ID@.
 *
 * First tries the parent record field: currentValues already carries inp* keys
 * built by buildProcessPayload. If that yields nothing, it falls back to global
 * session columns (AD_Client_ID / AD_Org_ID) that are written without the leading
 * "#" as a defaultValue yet are session-backed, not parent-record fields. Classic
 * resolves these from the request/session context, which keeps them under the
 * "#"-prefixed key. A real parent-record reference (e.g. @C_BPartner_ID@) is absent
 * from the session, so it stays undefined and the existing behaviour is preserved.
 * Returns undefined when no non-blank value is found.
 */
function resolveColumnToken(
  key: string,
  context: Record<string, unknown>,
  currentValues: Record<string, unknown>
): unknown {
  const inpKey = columnNameToInpKey(key);
  const recordVal = currentValues[inpKey] ?? currentValues[inpKey.toLowerCase()] ?? currentValues[key];
  if (!isBlank(recordVal)) return recordVal;

  const sessionVal = context[`#${key}`] ?? context[key];
  return isBlank(sessionVal) ? undefined : sessionVal;
}

/**
 * Evaluates simple Etendo system-variable expressions that the backend
 * DefaultsProcessActionHandler may not return for every parameter.
 *
 * Handles:
 *   @#Date@          → today in YYYY-MM-DD (ISO date for HTML date inputs)
 *   @#AD_Org_ID@     → current org ID from session context
 *   @#AD_Client_ID@  → current client ID from session context
 *   @#AD_User_ID@    → current user ID from session context
 *   @C_BPartner_ID@  → resolved from currentValues using inp-key lookup
 *
 * Returns undefined for expressions it cannot resolve (SQL, unknown variables).
 */
function evaluateSystemExpression(
  expr: string,
  context: Record<string, unknown>,
  currentValues: Record<string, unknown>
): unknown {
  const trimmed = expr.trim();

  // SQL expressions can only be evaluated server-side — skip them
  if (SQL_EXPRESSION_RE.test(trimmed)) return undefined;

  // Well-known system-date variable
  if (trimmed === "@#Date@") return todayISO();

  const singleToken = SINGLE_TOKEN_RE.exec(trimmed);
  if (!singleToken) return undefined;

  const key = singleToken[1];
  return key.startsWith("#") ? resolveSessionToken(key, context) : resolveColumnToken(key, context, currentValues);
}

/**
 * Builds an enriched context that always includes common system variables
 * so that expressions like @#Date@ resolve correctly even when the session
 * object does not include them.
 */
function buildEnrichedContext(context: Record<string, unknown>): Record<string, unknown> {
  const today = todayISO();
  return {
    // Inject #Date as today's date if not already set
    "#Date": today,
    "#CurrentDate": today,
    ...context,
  };
}

/**
 * Evaluates defaultValue expressions for process parameters.
 *
 * This function iterates through parameters that have a `defaultValue` expression
 * and evaluates them against the provided context and current form values.
 * Used when parameters have static options (selector.response) and the API
 * isn't called to provide default values.
 *
 * @param parameters - Record of process parameters to evaluate
 * @param context - Session context (typically from useUserStore)
 * @param currentValues - Current form values
 * @param windowId - AD window id, so `OB.PropertyStore.get` resolves window-scoped preferences
 * @returns Object with evaluated default values keyed by parameter name
 *
 * @example
 * const defaults = evaluateParameterDefaults(parameters, session, formValues);
 * // Returns: { adOrgId: "0", someField: "defaultValue" }
 */
export function evaluateParameterDefaults(
  parameters: Record<string, ProcessParameter>,
  context: Record<string, unknown>,
  currentValues: Record<string, unknown>,
  windowId?: string
): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  const enrichedContext = buildEnrichedContext(context);

  for (const param of Object.values(parameters)) {
    // Skip if no defaultValue expression
    if (!param.defaultValue) continue;

    // Multi-record selectors only accept CSV-of-IDs values, never scalar
    // literals like "N" / "Y" that some processes carry as a legacy
    // `defaultValue` expression (e.g. NotPostedDocuments.accounting_status).
    // Classic's OBMultiSelectorItem silently drops such values; we do the
    // same here so the picker starts empty as it does in Classic.
    if (param.reference === FIELD_REFERENCE_CODES.MULTI_SELECTOR.id) continue;

    // Skip if already has a non-empty value in form
    const existingValue = currentValues[param.name];
    if (existingValue !== undefined && existingValue !== null && existingValue !== "") continue;

    const expr = param.defaultValue;

    // Fast path: try to resolve simple system-variable expressions first,
    // before spinning up the JS compiler (cheaper and avoids parse errors for SQL).
    const systemValue = evaluateSystemExpression(expr, enrichedContext, currentValues);
    if (systemValue !== undefined) {
      defaults[param.name] = systemValue;
      logger.debug(`Evaluated system expression for ${param.name}:`, { expression: expr, result: systemValue });
      continue;
    }

    // Skip SQL expressions — they require server-side evaluation
    if (SQL_EXPRESSION_RE.test(expr.trim())) {
      logger.debug(`Skipping SQL defaultValue for ${param.name} (server-side only):`, expr);
      continue;
    }

    try {
      const compiledExpr = compileExpression(expr);
      const value = compiledExpr(enrichedContext, currentValues, windowId);

      if (value !== undefined && value !== null && value !== "") {
        defaults[param.name] = value;
        logger.debug(`Evaluated defaultValue for ${param.name}:`, {
          expression: expr,
          result: value,
        });
      }
    } catch (error) {
      logger.warn(`Error evaluating defaultValue for ${param.name}:`, expr, error);
    }
  }

  return defaults;
}

/**
 * Seeds `false` into Yes/No (boolean) parameters that ended up without a resolved value, matching
 * the classic unchecked checkbox. Without it, an absent boolean stays `undefined`, so display logic
 * like `@Param@=false` (compiled to `... == 'N'`) evaluates `false` and hides a field the classic UI
 * shows. Mutates `values` in place.
 *
 * @param values - Current form values (mutated in place)
 * @param parameters - Record of process parameters
 */
export function seedBooleanParameterDefaults(
  values: Record<string, unknown>,
  parameters: Record<string, ProcessParameter>
): void {
  for (const param of Object.values(parameters)) {
    if (param.reference !== FIELD_REFERENCE_CODES.BOOLEAN.id) continue;
    const current = values[param.name];
    if (current === undefined || current === null || current === "") {
      values[param.name] = false;
    }
  }
}

// Process-parameter columns whose value Classic auto-fills from the request/session
// context even when the parameter carries no `defaultValue` expression. The session
// stores them under the "#"-prefixed key (e.g. "#AD_Client_ID"). The organization is not here: a process
// parameter of it starts with the default the process defines, and empty when it has none (Valued Stock
// Report, ETP-6344) instead of the organization of the session.
const SESSION_COLUMN_NAMES: readonly string[] = ["AD_Client_ID"];
const SESSION_KEY_PREFIX = "#";

/** A value counts as empty when it is null, undefined or the empty string. */
function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/** Resolves a session-global column value, preferring the "#"-prefixed session key. */
function resolveSessionColumnValue(column: string, session: Record<string, unknown>): unknown {
  const prefixed = session[`${SESSION_KEY_PREFIX}${column}`];
  if (!isBlank(prefixed)) return prefixed;
  const raw = session[column];
  if (!isBlank(raw)) return raw;
  return undefined;
}

/**
 * Seeds the session-global column AD_Client_ID, when the parameter has no `defaultValue`
 * expression. Classic pre-fills these from the request/session context, but
 * DefaultsProcessActionHandler returns nothing for a parameter without an expression,
 * so a mandatory "Client"/"Organization" parameter would start empty. This mirrors
 * Classic generally for every process carrying such a parameter. Only blank values are
 * seeded, so a value already resolved (record field, default, user input) is preserved.
 * Mutates `values` in place.
 *
 * @param values - Current form values (mutated in place)
 * @param parameters - Record of process parameters
 * @param session - Session context (typically from useUserStore)
 */
export function seedSessionColumnDefaults(
  values: Record<string, unknown>,
  parameters: Record<string, ProcessParameter>,
  session: Record<string, unknown>
): void {
  for (const param of Object.values(parameters)) {
    const column = param.dBColumnName;
    if (!column || !SESSION_COLUMN_NAMES.includes(column)) continue;
    if (!isBlank(values[param.name])) continue;

    const sessionValue = resolveSessionColumnValue(column, session);
    if (sessionValue !== undefined) {
      values[param.name] = sessionValue;
    }
  }
}
