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
import { hasOpenDirectTabCall, parseOpenDirectTabCall } from "@/utils/window/openDirectTabCall";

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
export const RECORD_LINK_ATTRIBUTES = {
  TAB_ID: "data-tab-id",
  RECORD_ID: "data-record-id",
  FULL_LIST: "data-full-list",
  NEW_RECORD: "data-new-record",
  CRITERIA: "data-criteria",
} as const;

/** Server messages: the formatting tags plus links, whose known `onclick` was converted beforehand. */
const SERVER_MESSAGE_SANITIZE_CONFIG: Config & { RETURN_DOM_FRAGMENT: true } = {
  ALLOWED_TAGS: [...FORMATTING_TAGS, "a"],
  ALLOWED_ATTR: ["class", "href", ...Object.values(RECORD_LINK_ATTRIBUTES)],
  ALLOW_DATA_ATTR: false,
  ADD_URI_SAFE_ATTR: Object.values(RECORD_LINK_ATTRIBUTES),
  ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  RETURN_DOM_FRAGMENT: true,
};

const SCRIPT_HREF = /^\s*javascript:/i;

/** Whether a server message has a link that opens a record. */
export function hasRecordLink(text: unknown): boolean {
  return typeof text === "string" && hasOpenDirectTabCall(text);
}

/** Script of an element: its `onclick` or, as classic browsers run it, a `javascript:` address. */
function readScript(element: Element): string | undefined {
  const onclick = element.getAttribute("onclick");
  if (onclick) return onclick;
  const href = element.getAttribute("href") ?? "";
  if (!SCRIPT_HREF.test(href)) return undefined;
  try {
    return decodeURIComponent(href.replace(SCRIPT_HREF, ""));
  } catch {
    // A malformed address is not read: the link keeps only its text
    return "";
  }
}

/**
 * The anchor that carries the record link of `element`: the element itself or, for another tag, a new anchor around
 * its content, so the tag keeps its place in the message. `undefined` when the content cannot be a link: empty, or
 * inside or around another link.
 */
function recordLinkAnchor(element: Element): Element | undefined {
  if (element.tagName === "A") return element;
  const isLinkable = element.textContent?.trim() && !element.querySelector("a") && !element.parentElement?.closest("a");
  if (!isLinkable) return undefined;
  const anchor = element.ownerDocument.createElement("a");
  anchor.append(...element.childNodes);
  element.append(anchor);
  return anchor;
}

/** Moves the target of a record link to the attributes of its anchor. Returns whether the element loses a script. */
function convertRecordLink(element: Element): boolean {
  const script = readScript(element);
  if (script === undefined) return false;

  const target = parseOpenDirectTabCall(script);
  const anchor = target && recordLinkAnchor(element);
  if (!target || !anchor) return true;

  anchor.setAttribute(RECORD_LINK_ATTRIBUTES.TAB_ID, target.tabId);
  if (target.recordId) anchor.setAttribute(RECORD_LINK_ATTRIBUTES.RECORD_ID, target.recordId);
  if (target.opensFullList) anchor.setAttribute(RECORD_LINK_ATTRIBUTES.FULL_LIST, "");
  if (target.opensNewRecord) anchor.setAttribute(RECORD_LINK_ATTRIBUTES.NEW_RECORD, "");
  if (target.criteria) anchor.setAttribute(RECORD_LINK_ATTRIBUTES.CRITERIA, String(target.criteria));
  return false;
}

/**
 * Sanitizes a message of the server keeping its links. The classic record links become anchors with the
 * {@link RECORD_LINK_ATTRIBUTES} (also those written in a `javascript:` address or in the `onclick` of another tag),
 * the `http(s)` and `mailto` addresses are kept, and any other script is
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
