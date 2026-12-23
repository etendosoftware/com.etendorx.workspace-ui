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

import { useCallback } from "react";
import Image from "next/image";
import { useStyle, TEXT_LOGO } from "./styles";
import BackgroundImage from "@workspaceui/componentlibrary/src/assets/images/backgroundGradient.svg";
import LogoutIcon from "@workspaceui/componentlibrary/src/assets/icons/log-out.svg";
import IconButton from "@workspaceui/componentlibrary/src/components/IconButton";
import type { UserProfileProps } from "./types";
import { useUserContext } from "@/hooks/useUserContext";
import { useTranslation } from "@/hooks/useTranslation";
import { useGlobalUnsavedChangesGuard } from "@/hooks/useGlobalUnsavedChangesGuard";

const UserProfile: React.FC<UserProfileProps> = ({ photoUrl, name, onBeforeSignOff }) => {
  const { styles } = useStyle();
  const { logout } = useUserContext();
  const { t } = useTranslation();
  const { guard } = useGlobalUnsavedChangesGuard();

  /**
   * Manual sign-off only. The automatic logout paths (401 interceptor, keep-alive
   * expiry, expired password) call `logout()` directly and stay unguarded on purpose.
   */
  const handleSignOff = useCallback(() => {
    guard(() => {
      // Closes the single sign-on provider session first, while the preferences are still loaded
      onBeforeSignOff?.();
      logout({ manual: true });
    });
  }, [guard, logout, onBeforeSignOff]);

  return (
    <div className="flex flex-col items-center justify-center h-[9.5rem]">
      <BackgroundImage
        className={"absolute h-[9.5rem]"}
        alt={t("navigation.profile.backgroundAlt")}
        data-testid="BackgroundImage__d71b83"
      />
      <div className="top-4 right-4 z-10 absolute">
        <IconButton
          tooltip={t("common.logout")}
          onClick={handleSignOff}
          className="h-6 w-6 [&>svg]:w-4 [&>svg]:h-4"
          data-testid="profile-logout-button">
          <LogoutIcon data-testid="LogoutIcon__d71b83" />
        </IconButton>
      </div>
      <div style={styles.profileImageContainerStyles}>
        {photoUrl ? (
          <Image
            src={photoUrl}
            height={window.innerHeight}
            width={window.innerWidth}
            alt={t("navigation.profile.profileLabel")}
            className="w-full h-full rounded-full relative z-[2]"
            data-testid="Image__d71b83"
          />
        ) : (
          <div
            style={{
              ...styles.profileImageStyles,
              ...styles.profileWithoutImage,
            }}>
            {TEXT_LOGO}
          </div>
        )}
      </div>
      <p className="font-medium text-base leading-6 tracking-[0] font-inter mt-[0.75rem]">{name}</p>
    </div>
  );
};

export default UserProfile;
