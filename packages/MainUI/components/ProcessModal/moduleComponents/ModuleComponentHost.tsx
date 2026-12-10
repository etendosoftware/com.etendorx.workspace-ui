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

/**
 * @fileoverview Renders the module component a script opened (`openComponent`), inside the process dialog.
 *
 * The process dialog renders the host in place of its own content while a request is pending, so a module component
 * sits exactly where the New UI's own process components sat (same stacking, same styles). The component gets its
 * props, `onClose` (settles the `openComponent` promise) and `kit` (see ./kit.tsx). A component that fails while
 * rendering is closed with `undefined` instead of breaking the dialog.
 */

"use client";

import { Component, type ErrorInfo, type ReactNode, useCallback, useMemo, useSyncExternalStore } from "react";
import { useLanguage } from "@/contexts/language";
import { useUserStore } from "@/stores/userStore";
import { logger } from "@/utils/logger";
import {
  type ModuleComponentRequest,
  peekModuleComponent,
  resolveModuleComponent,
  subscribeModuleComponents,
} from "@/utils/processes/definition/moduleComponentStore";
import { buildModuleComponentKit } from "./kit";

const NO_REQUEST = () => undefined;

/** The pending module component request, or undefined. Subscribing also lets `openComponent` find a host. */
export function useModuleComponentRequest(): ModuleComponentRequest | undefined {
  return useSyncExternalStore(subscribeModuleComponents, peekModuleComponent, NO_REQUEST);
}

interface BoundaryProps {
  request: ModuleComponentRequest;
  children: ReactNode;
}

/** Closes a module component that throws while rendering, so a module error never breaks the dialog. */
class ModuleComponentBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error(`[moduleComponents] the component "${this.props.request.name}" failed`, error, info.componentStack);
    resolveModuleComponent(this.props.request.id, undefined);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface ModuleComponentHostProps {
  request: ModuleComponentRequest;
  /** Opens a tab on a record (the dialog's navigation, `kit.openTab`). */
  openTab: (tabId: string, recordId: string) => void;
}

/** Attribute of the element around a module component: the module CSS is scoped to it (see module-css.mjs). */
export const MODULE_SCOPE_ATTRIBUTE = "data-newui-module";

export default function ModuleComponentHost({ request, openTab }: ModuleComponentHostProps) {
  const { language } = useLanguage();
  const userId = useUserStore((state) => state.user?.id ?? "");
  const kit = useMemo(
    () => buildModuleComponentKit({ scope: request.scope, language: language ?? "", userId, openTab }),
    [request.scope, language, userId, openTab]
  );
  const onClose = useCallback((result?: unknown) => resolveModuleComponent(request.id, result), [request.id]);
  const ModuleComponent = request.component;

  return (
    <ModuleComponentBoundary key={request.id} request={request} data-testid="ModuleComponentBoundary__a3f1c2">
      {/* The module CSS applies only inside this element (module-css.mjs scopes it); it adds no box of its own. */}
      <div {...{ [MODULE_SCOPE_ATTRIBUTE]: "" }} className="contents" data-testid="ModuleComponentScope__a3f1c2">
        <ModuleComponent {...request.props} onClose={onClose} kit={kit} data-testid="ModuleComponent__a3f1c2" />
      </div>
    </ModuleComponentBoundary>
  );
}
