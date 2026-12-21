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

"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Backdrop, CircularProgress, Typography } from "@mui/material";
import ActionModal from "@workspaceui/componentlibrary/src/components/ActionModal";
import type { ActionButton } from "@workspaceui/componentlibrary/src/components/ActionModal/types";
import { useEscapeLayer } from "@/hooks/useEscapeLayer";
import { useTranslation } from "@/hooks/useTranslation";
import {
  clearDialogs,
  type DialogKind,
  type DialogRequest,
  peekDialog,
  resolveDialog,
  subscribeDialogs,
} from "@/utils/processes/definition/dialogs";
import { clearPrompt, getPrompt, subscribePrompt } from "@/utils/processes/definition/promptStore";

/**
 * The processing indicator a script shows with `isc.showPrompt(message)` until `isc.clearPrompt()`: it covers the
 * modal and announces the message to screen readers.
 */
function ProcessPrompt() {
  const message = useSyncExternalStore(subscribePrompt, getPrompt, getPrompt);

  // A prompt still shown when the modal closes must not stay for the next one.
  useEffect(() => () => clearPrompt(), []);

  if (message === null) return null;

  return (
    // The backdrop hides itself from assistive technology by default: this one carries the message to announce.
    <Backdrop
      open
      aria-hidden={false}
      sx={{
        zIndex: (theme) => theme.zIndex.modal + 1,
        flexDirection: "column",
        gap: 2,
        color: (theme) => theme.palette.common.white,
      }}
      data-testid="Backdrop__e16b02">
      <CircularProgress color="inherit" aria-hidden data-testid="CircularProgress__e16b02" />
      <Typography component="output" aria-live="polite" data-testid="Typography__e16b02">
        {message}
      </Typography>
    </Backdrop>
  );
}

/**
 * Renders the active process dialog (`confirm` / `warn` / `say`) requested by a
 * migrated script. Subscribes to the singleton dialog queue and shows one dialog
 * at a time through the shared {@link ActionModal}. Mounted inside the process
 * modal, so its lifecycle is bound to the modal: on unmount every pending dialog
 * resolves to `false` (the safe default) instead of hanging.
 */
export default function ProcessDialogHost() {
  const current = useSyncExternalStore(subscribeDialogs, peekDialog, peekDialog);

  // Resolve any dialog still pending when the host unmounts (modal closed).
  useEffect(() => () => clearDialogs(false), []);

  // Escape answers this dialog, not the process that opened it, even when the focus is not inside
  useEscapeLayer(Boolean(current), () => {
    if (current) resolveDialog(current.id, false);
  });

  return (
    <>
      <ProcessPrompt data-testid="ProcessPrompt__e16b02" />
      {current && <ScriptDialog current={current} data-testid="ScriptDialog__e16b02" />}
    </>
  );
}

/** One dialog of the queue, with the buttons of its kind. */
function ScriptDialog({ current }: { current: DialogRequest }) {
  const { t } = useTranslation();

  const defaultTitle = (kind: DialogKind): string => {
    switch (kind) {
      case "warn":
        return t("process.warning");
      case "say":
        return t("process.messageTitle");
      default:
        return t("common.confirm");
    }
  };

  const resolve = (request: DialogRequest, result: boolean) => resolveDialog(request.id, result);

  const buttons: ActionButton[] =
    current.kind === "confirm"
      ? [
          { id: "cancel", label: t("common.cancel"), variant: "secondary", onClick: () => resolve(current, false) },
          { id: "confirm", label: t("common.confirm"), variant: "primary", onClick: () => resolve(current, true) },
        ]
      : [{ id: "ok", label: t("common.confirm"), variant: "primary", onClick: () => resolve(current, true) }];

  return (
    <ActionModal
      isOpen
      title={current.title ?? defaultTitle(current.kind)}
      message={current.message}
      buttons={buttons}
      onClose={() => resolve(current, false)}
      t={t}
      data-testid="ActionModal__e16b02"
    />
  );
}
