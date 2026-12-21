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

import { useMemo } from "react";
import { useTheme } from "@mui/material";
import Info from "@workspaceui/componentlibrary/src/assets/icons/info.svg";
import PrimaryTabs from "@workspaceui/componentlibrary/src/components/PrimaryTab";
import type { TabItem } from "@workspaceui/componentlibrary/src/components/PrimaryTab/types";
import StatusModal from "@workspaceui/componentlibrary/src/components/StatusModal";
import { useFormViewContext } from "./contexts/FormViewContext";
import StatusBar from "./StatusBar";
import { useTranslation } from "@/hooks/useTranslation";
import type { Field } from "@workspaceui/api-client/src/api/types";
import type { StatusModalState } from "@workspaceui/componentlibrary/src/components/StatusModal/types";
import type { NavigationState } from "@/hooks/useRecordNavigation";
import { useUserStore } from "@/stores/userStore";
import { useTabContext } from "@/contexts/tab";
import { compileExpression } from "./selectors/BaseSelector";
import { useEvaluationContext } from "@/hooks/evaluation/useEvaluationContext";
import { useDisplayLogicFormValues } from "@/hooks/evaluation/useDisplayLogicFormValues";

/**
 * The section navigator (pills + sections menu) is off by default: the collapsible sections already
 * list the same content. Pass a finite `minSectionsForNavigator` to bring it back.
 */
const MIN_SECTIONS_FOR_NAVIGATOR = Number.POSITIVE_INFINITY;

interface FormHeaderProps {
  statusBarFields: Record<string, Field>;
  groups: Array<[string | null, { identifier: string; fields: Record<string, Field> }]>;
  statusModal: StatusModalState;
  hideStatusModal: () => void;
  navigationState?: NavigationState;
  onNavigateNext?: () => void;
  onNavigatePrevious?: () => void;
  isNavigating?: boolean;
  /** Fewer sections than this hide the section navigator. */
  minSectionsForNavigator?: number;
}

export function FormHeader({
  statusBarFields,
  groups,
  statusModal,
  hideStatusModal,
  navigationState,
  onNavigateNext,
  onNavigatePrevious,
  isNavigating,
  minSectionsForNavigator = MIN_SECTIONS_FOR_NAVIGATOR,
}: FormHeaderProps) {
  const theme = useTheme();
  const { selectedTab, handleTabChange, getIconForGroup } = useFormViewContext();
  const session = useUserStore((s) => s.session);
  const { tab } = useTabContext();
  const formData = useDisplayLogicFormValues(tab?.fields);

  const evaluationContext = useEvaluationContext({
    values: formData,
    fields: tab?.fields,
    context: session,
    windowId: tab?.window,
  });

  const defaultIcon = useMemo(
    () => <Info fill={theme.palette.baselineColor.neutral[80]} data-testid="Info__cb26f1" />,
    [theme.palette.baselineColor.neutral]
  );

  const { t } = useTranslation();

  const tabs: TabItem[] = useMemo(() => {
    return groups
      .filter(([, group]) => {
        // Special sections (Notes, Attachments, Linked Items) have no fields — always show them.
        if (Object.keys(group.fields).length === 0) return true;

        return Object.values(group.fields).some((field) => {
          if (!field.displayed) return false;
          if (!field.displayLogicExpression) return true;
          const compiledExpr = compileExpression(field.displayLogicExpression);
          try {
            // A failed context build shows the section, like a failed expression always has.
            if (!evaluationContext) return true;
            return compiledExpr(evaluationContext, evaluationContext, tab?.window);
          } catch {
            return true;
          }
        });
      })
      .map(([id, group]) => ({
        id: String(id || "_main"),
        icon: getIconForGroup(group.identifier),
        label: group.identifier === "More Information" ? t("forms.sections.moreInformation") : group.identifier,
        fill: theme.palette.baselineColor.neutral[80],
        hoverFill: theme.palette.baselineColor.neutral[0],
        showInTab: true,
      }));
  }, [groups, evaluationContext, tab?.window, getIconForGroup, theme.palette.baselineColor.neutral, t]);

  return (
    <>
      {statusModal.open && (
        <StatusModal
          statusType={statusModal.statusType}
          statusText={statusModal.statusText}
          errorMessage={statusModal.errorMessage}
          saveLabel={statusModal.saveLabel}
          secondaryButtonLabel={statusModal.secondaryButtonLabel}
          onClose={hideStatusModal}
          isDeleteSuccess={statusModal.isDeleteSuccess}
          data-testid="StatusModal__cb26f1"
        />
      )}
      <StatusBar
        fields={statusBarFields}
        navigationState={navigationState}
        onNavigateNext={onNavigateNext}
        onNavigatePrevious={onNavigatePrevious}
        isNavigating={isNavigating}
        data-testid="StatusBar__cb26f1"
      />
      {tabs.length >= minSectionsForNavigator && (
        <PrimaryTabs
          tabs={tabs}
          onChange={handleTabChange}
          selectedTab={selectedTab}
          icon={defaultIcon}
          ariaLabel={t("primaryTabs.label")}
          data-testid="PrimaryTabs__cb26f1"
        />
      )}
    </>
  );
}
