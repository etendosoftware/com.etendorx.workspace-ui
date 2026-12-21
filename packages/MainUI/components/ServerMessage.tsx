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
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

"use client";

import { createElement, useMemo, type ReactNode } from "react";
import { useOpenRecordLink } from "@/hooks/navigation/useOpenRecordLink";
import { RECORD_LINK_ATTRIBUTES, sanitizeServerMessage } from "@/utils/processes/definition/sanitizeHtml";
import type { RecordLinkTarget } from "@/utils/window/openDirectTabCall";

const LINK_CLASS = "underline font-medium hover:opacity-80 transition-opacity";

interface RecordLinkProps {
  target: RecordLinkTarget;
  onOpenRecord?: () => void;
  children: ReactNode;
}

/** Link of a message that opens a record in its window. */
function RecordLink({ target, onOpenRecord, children }: Readonly<RecordLinkProps>) {
  const openRecordLink = useOpenRecordLink();
  return (
    <button
      type="button"
      className={`${LINK_CLASS} inline text-left cursor-pointer`}
      onClick={() => openRecordLink(target, onOpenRecord)}
      data-testid={`ServerMessage__recordLink__${target.recordId ?? target.tabId}`}>
      {children}
    </button>
  );
}

/** An anchor of the message: a link to a record, an external link or, without a target, just its text. */
function renderAnchor(anchor: Element, key: number, children: ReactNode, onOpenRecord?: () => void): ReactNode {
  const tabId = anchor.getAttribute(RECORD_LINK_ATTRIBUTES.TAB_ID);
  if (tabId !== null) {
    const target: RecordLinkTarget = {
      tabId,
      recordId: anchor.getAttribute(RECORD_LINK_ATTRIBUTES.RECORD_ID) ?? undefined,
      opensFullList: anchor.hasAttribute(RECORD_LINK_ATTRIBUTES.FULL_LIST),
      opensNewRecord: anchor.hasAttribute(RECORD_LINK_ATTRIBUTES.NEW_RECORD),
      criteria: anchor.getAttribute(RECORD_LINK_ATTRIBUTES.CRITERIA) ?? undefined,
    };
    return (
      <RecordLink key={key} target={target} onOpenRecord={onOpenRecord} data-testid="RecordLink__77ea38">
        {children}
      </RecordLink>
    );
  }
  const href = anchor.getAttribute("href");
  if (href) {
    return (
      <a key={key} href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        {children}
      </a>
    );
  }
  return <span key={key}>{children}</span>;
}

/** React node of a sanitized node of the message. */
function renderNode(node: Node, key: number, onOpenRecord?: () => void): ReactNode {
  if (node.nodeType !== Node.ELEMENT_NODE) return node.textContent;

  const element = node as Element;
  const children = renderNodes(element, onOpenRecord);
  if (element.tagName === "A") return renderAnchor(element, key, children, onOpenRecord);

  const className = element.getAttribute("class") ?? undefined;
  // Without children the prop is omitted: `br` accepts none
  return createElement(element.tagName.toLowerCase(), { key, className }, ...children);
}

function renderNodes(parent: Node, onOpenRecord?: () => void): ReactNode[] {
  return [...parent.childNodes].map((node, index) => renderNode(node, index, onOpenRecord));
}

export interface ServerMessageProps {
  /** Text of the server as it came; it is sanitized here. */
  text: string;
  className?: string;
  /** Runs before the record of a link opens, e.g. to close the dialog that shows the message. */
  onOpenRecord?: () => void;
}

/**
 * Text of a message of the server, which may have HTML. Every place that shows server messages renders them
 * here: the formatting is kept, the links to records open them as in classic, the external links open in a
 * new browser tab and no other script runs.
 */
export default function ServerMessage({ text, className, onOpenRecord }: Readonly<ServerMessageProps>) {
  const content = useMemo(() => sanitizeServerMessage(text), [text]);
  return <div className={className}>{renderNodes(content, onOpenRecord)}</div>;
}
