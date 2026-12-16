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

import { useRef, useState, useEffect } from "react";
import ReactDOM from "react-dom";
import { computeTooltipPlacement, TOOLTIP_MARGIN, type TooltipPlacement, type TooltipPosition } from "./placement";

const SHOW_DELAY = 600;
/** Wider titles wrap instead of leaving the screen. */
const TOOLTIP_MAX_WIDTH = `calc(100vw - ${TOOLTIP_MARGIN * 2}px)`;

const TITLE_CLASSES =
  "bg-gray-900 text-white dark:bg-[#ececf1] dark:text-[#16171b] text-sm rounded px-2 py-1 shadow-md break-words";
/** Keeps the line breaks of the title while still wrapping long lines. */
const MULTILINE_TITLE_CLASSES = `${TITLE_CLASSES} whitespace-pre-line`;

/**
 * Classes of the tooltip text box.
 *
 * @param multiline whether the line breaks of the title are honored
 * @returns the class list
 */
const getTitleClassName = (multiline: boolean): string => (multiline ? MULTILINE_TITLE_CLASSES : TITLE_CLASSES);

/**
 * Whether the content of the tooltip is cut by its own overflow (an ellipsis): its full text
 * does not fit in the width it has.
 *
 * @param wrapper the element that wraps the content
 * @returns true when the content is wider than the space it is shown in
 */
const isContentTruncated = (wrapper: HTMLElement | null): boolean => {
  const content = wrapper?.firstElementChild;
  return content ? content.scrollWidth > content.clientWidth : false;
};

/** What makes the tooltip show: the pointer over its content or the keyboard focus in it. */
export type TooltipTrigger = "hover" | "focus";

export interface TooltipProps {
  title?: string;
  children: React.ReactNode;
  position?: TooltipPosition;
  containerClassName?: string;
  disabled?: boolean;
  /** Honors the line breaks of `title`, for tooltips that list one item per line. */
  multiline?: boolean;
  /**
   * Shows the tooltip only while its content is truncated, for a title that repeats a text cut
   * by an ellipsis. Checked on each hover, so it follows the width the content has at that time.
   */
  onlyWhenTruncated?: boolean;
  /**
   * Computes the title each time the tooltip is about to show, for a text that depends on what is on screen at that
   * moment. An empty result shows nothing. It replaces `title`, and while there is a result the native `title` of
   * the ancestors is silenced, so two tooltips never show at once.
   */
  resolveTitle?: (wrapper: HTMLElement, trigger: TooltipTrigger) => string;
}

/**
 * Whether the focus on `target` comes from the keyboard. A click focuses a button too, and it already shows the
 * tooltip through the mouse, so only the focus a screen of keys can see is taken. Where `:focus-visible` is not
 * supported, any focus counts.
 */
const isKeyboardFocus = (target: EventTarget): boolean => {
  try {
    return target instanceof Element && target.matches(":focus-visible");
  } catch {
    return true;
  }
};

const Tooltip: React.FC<TooltipProps> = ({
  title,
  children,
  position = "bottom",
  containerClassName,
  disabled,
  multiline = false,
  onlyWhenTruncated = false,
  resolveTitle,
}) => {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<TooltipPlacement | null>(null);
  const [resolvedTitle, setResolvedTitle] = useState("");
  const shownTitle = resolveTitle ? resolvedTitle : title;

  const wrapperRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const showTimer = useRef<number | null>(null);
  // A press focuses a text field right after it; that focus must not bring back the tooltip the press has hidden
  const isPressing = useRef(false);

  useEffect(() => {
    if (!visible || !shownTitle || !wrapperRef.current || !tooltipRef.current) return;

    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    const viewport = { width: window.innerWidth, height: window.innerHeight };

    setCoords(computeTooltipPlacement(position, wrapperRef.current.getBoundingClientRect(), tooltipRect, viewport));
  }, [visible, position, shownTitle]);

  useEffect(() => {
    return () => {
      if (showTimer.current) {
        clearTimeout(showTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    if (disabled) {
      hideTooltip();
    }
  }, [disabled]);

  // Dismissible without moving the focus (WCAG 1.4.13). While the tooltip of the focused element is showing, the
  // Escape is only for it: it is taken in the capture phase so that it does not also reach the Escape shortcuts of the page, such as the one
  // that leaves the form for the grid
  useEffect(() => {
    if (!visible) return;
    const handleEscape = (event: KeyboardEvent) => {
      // Only for the tooltip of the element that has the focus: one shown because the pointer rests on its
      // element leaves the Escape to the page
      if (event.key !== "Escape" || !wrapperRef.current?.contains(document.activeElement)) return;
      event.stopPropagation();
      hideTooltip();
    };
    // On the window, which gets the key before the document, where the modals listen for their own Escape
    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [visible]);

  /** Updates the computed title. Returns whether there is something to show. */
  const refreshTitle = (trigger: TooltipTrigger): boolean => {
    if (!resolveTitle) return true;
    const nextTitle = wrapperRef.current ? resolveTitle(wrapperRef.current, trigger) : "";
    setResolvedTitle(nextTitle);
    return nextTitle !== "";
  };

  const showTooltip = (trigger: TooltipTrigger) => {
    if (disabled) return;
    if (onlyWhenTruncated && !isContentTruncated(wrapperRef.current)) return;
    if (!refreshTitle(trigger)) return;
    if (showTimer.current) clearTimeout(showTimer.current);
    showTimer.current = window.setTimeout(() => {
      // Computed again: the content may have changed during the delay
      setVisible(refreshTitle(trigger));
    }, SHOW_DELAY);
  };

  /**
   * React sends to the wrapper the events of the popups its content opens, although they are drawn elsewhere in the
   * page. They are not about the content, so a computed title ignores them.
   */
  const isFromPopup = (target: EventTarget): boolean =>
    Boolean(resolveTitle) && !wrapperRef.current?.contains(target as Node);

  const handleMouseDown = () => {
    hideTooltip();
    isPressing.current = true;
    window.setTimeout(() => {
      isPressing.current = false;
    }, 0);
  };

  const handleFocus = (target: EventTarget) => {
    if (resolveTitle && isPressing.current) return;
    if (isFromPopup(target) || !isKeyboardFocus(target)) return;
    showTooltip("focus");
  };

  const hideTooltip = () => {
    if (showTimer.current) {
      clearTimeout(showTimer.current);
      showTimer.current = null;
    }
    setVisible(false);
  };

  const getArrowStyles = () => {
    const base = "absolute w-2 h-2 rotate-45 bg-gray-900 dark:bg-[#ececf1]";

    switch (position) {
      case "top":
        return `${base} bottom-[-4px] -translate-x-1/2`;
      case "bottom":
        return `${base} top-[-4px] -translate-x-1/2`;
      case "left":
        return `${base} right-[-4px] -translate-y-1/2`;
      case "right":
        return `${base} left-[-4px] -translate-y-1/2`;
    }
  };

  const getArrowOffsetStyle = (): React.CSSProperties => {
    if (position === "top" || position === "bottom") return { left: coords?.arrowOffset };
    return { top: coords?.arrowOffset };
  };

  // With a computed title the wrapper is always there: adding it later would mount the content again
  if (!title && !resolveTitle) return <>{children}</>;

  // `group` is left out with a computed title: the content may have its own `group-hover` styles
  const wrapperClassName = resolveTitle ? "relative" : "relative group";

  return (
    <div
      ref={wrapperRef}
      className={`${wrapperClassName} ${containerClassName ?? ""}`}
      title={resolvedTitle ? "" : undefined}
      onMouseEnter={(event) => {
        if (!isFromPopup(event.target)) showTooltip("hover");
      }}
      onMouseLeave={hideTooltip}
      onMouseDown={handleMouseDown}
      onFocus={(event) => handleFocus(event.target)}
      onBlur={hideTooltip}>
      {children}
      {visible &&
        ReactDOM.createPortal(
          // Over the dropdown lists (z-[9999]), whose options have tooltips too
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              top: coords?.top,
              left: coords?.left,
              maxWidth: TOOLTIP_MAX_WIDTH,
              visibility: coords?.top != null && coords?.left != null ? "visible" : "hidden",
            }}
            className="fixed z-[10000] w-max opacity-100 transition-opacity duration-100 pointer-events-none">
            <div className="relative">
              <div className={getArrowStyles()} style={getArrowOffsetStyle()} />
              <div className={getTitleClassName(multiline)}>{shownTitle}</div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default Tooltip;
