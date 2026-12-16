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
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import DOMPurify, { type Config } from "dompurify";
import { logger } from "@/utils/logger";

const FORMATTING_TAGS = ["b", "i", "em", "strong", "br", "span", "p", "ul", "ol", "li", "code"];

/**
 * Locked DOMPurify configuration for texts without links (the help drawer). Formatting tags
 * only — no anchors, scripts, iframes, forms or inputs; `class` is the sole
 * allowed attribute; every event handler / dangerous attribute is forbidden.
 * Server messages, which may carry links, use {@link sanitizeServerMessage}.
 *
 * The config is intentionally not exported nor parameterized: migrated scripts
 * cannot relax it.
 */
const FORMATTING_SANITIZE_CONFIG: Config = {
  ALLOWED_TAGS: FORMATTING_TAGS,
  ALLOWED_ATTR: ["class"],
  FORBID_ATTR: ["style", "srcdoc", "formaction", "onerror", "onclick", "onload", "onmouseover"],
  // Defense in depth: with <a> forbidden no URI attribute should reach the
  // sanitizer, but this guards against any future allowlist relaxation.
  ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  // Ensure the string overload (never RETURN_DOM) is selected.
  RETURN_DOM: false,
  RETURN_DOM_FRAGMENT: false,
};

/** Attributes that carry the target of a record link once its classic `onclick` was converted. */
export const RECORD_LINK_ATTRIBUTES = { TAB_ID: "data-tab-id", RECORD_ID: "data-record-id" } as const;

/** Server messages: the formatting tags plus links, whose known `onclick` was converted beforehand. */
const SERVER_MESSAGE_SANITIZE_CONFIG: Config & { RETURN_DOM_FRAGMENT: true } = {
  ALLOWED_TAGS: [...FORMATTING_TAGS, "a"],
  ALLOWED_ATTR: ["class", "href", ...Object.values(RECORD_LINK_ATTRIBUTES)],
  ALLOW_DATA_ATTR: false,
  ADD_URI_SAFE_ATTR: Object.values(RECORD_LINK_ATTRIBUTES),
  ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  RETURN_DOM_FRAGMENT: true,
};

/** The call of a classic record link: `OB.Utilities.openDirectTab('<tab>', '<record>')`. */
const OPEN_DIRECT_TAB_CALL = /OB\.Utilities\.openDirectTab\(([^)]*)\)/;
const SCRIPT_HREF = /^\s*javascript:/i;

/** Record a link of a server message opens. Without `recordId` the tab opens in its grid, as in classic. */
export interface RecordLinkTarget {
  tabId: string;
  recordId?: string;
}

/** An argument of the call without its quotes and, as classic `removeFragment`, without its `#` fragment. */
const cleanArgument = (argument = ""): string => argument.replaceAll(/["'\s]/g, "").split("#")[0];

/** Target of an `openDirectTab` call, or `undefined` when the handler is any other script. */
function parseRecordLink(handler: string): RecordLinkTarget | undefined {
  const call = OPEN_DIRECT_TAB_CALL.exec(handler);
  if (!call) return undefined;
  const [tabId, recordId] = call[1].split(",");
  return { tabId: cleanArgument(tabId), recordId: cleanArgument(recordId) || undefined };
}

/** Whether a server message has a link that opens a record. */
export function hasRecordLink(text: unknown): boolean {
  return typeof text === "string" && OPEN_DIRECT_TAB_CALL.test(text);
}

/** Moves the target of a record link to its attributes. Returns whether the element loses a script. */
function convertRecordLink(element: Element): boolean {
  const handler = element.getAttribute("onclick");
  if (!handler) return SCRIPT_HREF.test(element.getAttribute("href") ?? "");

  const target = element.tagName === "A" ? parseRecordLink(handler) : undefined;
  if (!target) return true;

  element.setAttribute(RECORD_LINK_ATTRIBUTES.TAB_ID, target.tabId);
  if (target.recordId) element.setAttribute(RECORD_LINK_ATTRIBUTES.RECORD_ID, target.recordId);
  return false;
}

/**
 * Sanitizes a message of the server keeping its links. The classic record links become anchors with the
 * {@link RECORD_LINK_ATTRIBUTES}, the `http(s)` and `mailto` addresses are kept, and any other script is
 * removed: its text stays, without an action, and the console names the message it came from.
 *
 * @param text - Raw message text (may contain HTML)
 * @returns Safe nodes to render (see `ServerMessage`)
 */
export function sanitizeServerMessage(text: string): DocumentFragment {
  // A parsed document is inert: nothing runs or loads while the links are converted.
  const { body } = new DOMParser().parseFromString(text, "text/html");
  const removedScripts = [...body.querySelectorAll("[onclick], a[href]")].filter(convertRecordLink);
  if (removedScripts.length > 0) {
    logger.warn("[ServerMessage] Removed an unsupported script from the message:", text);
  }
  return DOMPurify.sanitize(body, SERVER_MESSAGE_SANITIZE_CONFIG);
}

/**
 * Sanitizes an HTML string with the locked formatting-only allowlist above.
 * Returns a safe HTML string suitable for `dangerouslySetInnerHTML`.
 *
 * @param text - Raw message text (may contain formatting HTML).
 * @returns Sanitized HTML (formatting tags only).
 */
export function sanitizeMessageHtml(text: string): string {
  if (!text) return "";
  return DOMPurify.sanitize(text, FORMATTING_SANITIZE_CONFIG);
}
