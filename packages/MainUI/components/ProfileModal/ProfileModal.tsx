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

import { useLanguage } from "@/contexts/language";
import { useTranslation } from "@/hooks/useTranslation";
import { useTheme } from "@mui/material";
import IconButton from "@workspaceui/componentlibrary/src/components/IconButton";
import Tooltip from "@workspaceui/componentlibrary/src/components/Tooltip";
import type { Option } from "@workspaceui/componentlibrary/src/components/Input/Select/types";
import Menu from "@workspaceui/componentlibrary/src/components/Menu";
import type { Language, TranslationKeys } from "@workspaceui/componentlibrary/src/locales/types";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import CheckCircle from "../../../ComponentLibrary/src/assets/icons/check-circle.svg";
import ToggleSection from "./ToggleButton";
import SelectorList from "./ToggleSection";
import UserProfile from "./UserProfile";
import { useStyle } from "./styles";
import type { ProfileModalProps } from "./types";
import Button from "@workspaceui/componentlibrary/src/components/Button/Button";
import { useWindowStore } from "@/stores/windowStore";
import { useUnsavedChangesStore } from "@/stores/unsavedChangesStore";
import { useGlobalUnsavedChangesGuard } from "@/hooks/useGlobalUnsavedChangesGuard";
import { useSSO } from "@/hooks/useSSO";
import { closeSsoProviderSession } from "@/utils/session/ssoProvider";
import SsoLinkSection from "./SsoLinkSection";
import { toast } from "sonner";
import { computeProfileUpdates } from "./profileUpdates";
import { PASSWORD_CHANGED_MESSAGE_CODE, resolvePasswordErrorMessage, submitPasswordChange } from "@/utils/password";
import { resolveCatalogLabel } from "@/utils/catalogLabel";
import { buildProfileContextTooltip } from "./profileContext";
import { ROLE_SELECT_ID } from "./constants";
import { sortRoleTree, toOption } from "./profileOrdering";

const DefaultOrg = { title: "*", value: "0", id: "0" };

/** Panels the modal can show. */
const PROFILE_SECTIONS = {
  PROFILE: "profile",
  PASSWORD: "password",
} as const;

/** Labels of the section tabs, so they follow the user language instead of the fixed texts of the callers. */
const SECTION_LABEL_KEYS: Record<string, TranslationKeys> = {
  [PROFILE_SECTIONS.PROFILE]: "navigation.profile.profileLabel",
  [PROFILE_SECTIONS.PASSWORD]: "navigation.profile.passwordLabel",
};

const ProfileModal: React.FC<ProfileModalProps> = ({
  userPhotoUrl,
  userName,
  userEmail,
  icon,
  sections,
  currentRole,
  currentOrganization,
  currentWarehouse,
  currentClient,
  roles,
  changeProfile,
  onSetDefaultConfiguration,
  onPasswordChange,
  logger,
  translations,
  language,
  languages,
  onLanguageChange,
  saveAsDefault,
  onSaveAsDefaultChange,
  onProfileApplied,
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const { styles } = useStyle();
  const { config: ssoConfig, startLink, startAuth0Link } = useSSO();
  // Classic closes the provider session on logout only with ETRX_AllowSSOLogin = Y (see closeSsoProviderSession)
  const closeSsoSession = useCallback(() => closeSsoProviderSession(ssoConfig), [ssoConfig]);
  const [currentSection, setCurrentSection] = useState<string>(PROFILE_SECTIONS.PROFILE);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const { language: initialLanguage, getFlag, getLabel } = useLanguage();
  const [languagesFlags, setLanguageFlags] = useState(getFlag(initialLanguage));
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const cleanWindowState = useWindowStore((s) => s.cleanState);
  const setBypassUnloadWarning = useUnsavedChangesStore((s) => s.setBypassUnloadWarning);
  const { guard } = useGlobalUnsavedChangesGuard();
  // Organizations and warehouses in the Classic order: the first ones are the ones a change fills in.
  const orderedRoles = useMemo(() => sortRoleTree(roles), [roles]);

  const [selectedRole, setSelectedRole] = useState<Option | null>(() => {
    if (currentRole) {
      return { title: currentRole.name, value: currentRole.id, id: currentRole.id };
    }
    return null;
  });

  const selectedClient = useMemo(() => {
    const client = selectedRole && orderedRoles.find((r) => r.id === selectedRole.value)?.client;
    return client ? { title: client, value: client, id: client } : null;
  }, [selectedRole, orderedRoles]);

  const [selectedOrg, setSelectedOrg] = useState<Option>(() => {
    if (currentOrganization) {
      return { title: currentOrganization.name, value: currentOrganization.id, id: currentOrganization.id };
    }
    return DefaultOrg;
  });

  const [selectedWarehouse, setSelectedWarehouse] = useState<Option | null>(() => {
    if (currentWarehouse) {
      return { title: currentWarehouse.name, value: currentWarehouse.id, id: currentWarehouse.id };
    }
    return null;
  });

  const [selectedLanguage, setSelectedLanguage] = useState<Option | null>(() => {
    const currentLang = languages.find((lang) => lang.language === language);
    return currentLang
      ? {
          title: currentLang.name,
          value: currentLang.language,
          id: currentLang.id,
        }
      : null;
  });

  const restoreSessionProfile = useCallback(() => {
    if (currentRole) {
      setSelectedRole({ title: currentRole.name, value: currentRole.id, id: currentRole.id });
    }

    if (currentOrganization) {
      setSelectedOrg({ title: currentOrganization.name, value: currentOrganization.id, id: currentOrganization.id });
    }

    if (currentWarehouse) {
      setSelectedWarehouse({
        title: currentWarehouse.name,
        value: currentWarehouse.id,
        id: currentWarehouse.id,
      });
    } else {
      // The refreshed session has no warehouse for this profile; clear the stale
      // selection instead of leaving a warehouse that belongs to the previous role/org.
      setSelectedWarehouse(null);
    }
  }, [currentRole, currentOrganization, currentWarehouse]);

  useEffect(() => {
    restoreSessionProfile();
  }, [restoreSessionProfile]);

  const restoreSessionLanguage = useCallback(() => {
    if (language) {
      const currentLang = languages.find((lang) => lang.language === language);
      if (currentLang) {
        setSelectedLanguage({
          title: currentLang.name,
          value: currentLang.language,
          id: currentLang.id,
        });
      }
    }
  }, [language, languages]);

  useEffect(() => {
    restoreSessionLanguage();
  }, [restoreSessionLanguage]);

  const handleRoleChange = useCallback(
    (_event: React.SyntheticEvent<Element, Event>, value: Option | null) => {
      setSelectedRole(value);

      if (value) {
        // Parity with Classic (ob-user-profile-widget.js itemChanged): a role change moves to the
        // first organization of the sorted list and to the first warehouse of that organization.
        const selectedRoleData = orderedRoles.find((role) => role.id === value.value);
        const defaultOrganization = selectedRoleData?.organizations?.[0];
        const defaultWarehouse = defaultOrganization?.warehouses?.[0];
        setSelectedOrg(defaultOrganization ? toOption(defaultOrganization) : DefaultOrg);
        setSelectedWarehouse(defaultWarehouse ? toOption(defaultWarehouse) : null);
      } else {
        setSelectedOrg(DefaultOrg);
        setSelectedWarehouse(null);
      }
    },
    [orderedRoles]
  );

  const handleOrgChange = useCallback(
    (_event: React.SyntheticEvent<Element, Event>, value: Option | null) => {
      const org = value ?? DefaultOrg;
      setSelectedOrg(org);
      // Parity with Classic (ob-user-profile-widget.js itemChanged): selecting an
      // organization moves the warehouse to that org's first warehouse.
      const role = orderedRoles.find((r) => r.id === selectedRole?.value);
      const firstWarehouse = role?.organizations.find((o) => o.id === org.value)?.warehouses?.[0];
      setSelectedWarehouse(firstWarehouse ? toOption(firstWarehouse) : null);
    },
    [orderedRoles, selectedRole]
  );

  const handleWarehouseChange = useCallback((_event: React.SyntheticEvent<Element, Event>, value: Option | null) => {
    setSelectedWarehouse(value);
    if (value) {
      localStorage.setItem("currentWarehouse", JSON.stringify(value));
    }
  }, []);

  const handleToggle = useCallback(
    (section: string) => {
      if (currentSection === PROFILE_SECTIONS.PASSWORD && section !== PROFILE_SECTIONS.PASSWORD) {
        setCurrentPwd("");
        setNewPwd("");
        setConfirmPwd("");
        setPasswordError("");
      }
      setCurrentSection(section);
    },
    [currentSection]
  );

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!anchorEl) {
        // Parity with Classic (ob-user-profile-widget.js doShow): the menu always opens with the values of the
        // session, not with a selection that was never applied.
        restoreSessionProfile();
        restoreSessionLanguage();
        setLanguageFlags(getFlag(initialLanguage));
        setAnchorEl(event.currentTarget);
      } else {
        setAnchorEl(null);
      }
    },
    [anchorEl, restoreSessionProfile, restoreSessionLanguage, getFlag, initialLanguage]
  );

  const handleClose = useCallback(() => {
    setAnchorEl(null);
    setCurrentSection(PROFILE_SECTIONS.PROFILE);
    setCurrentPwd("");
    setNewPwd("");
    setConfirmPwd("");
    setPasswordError("");
  }, []);

  const getProfileUpdates = useCallback(() => {
    const params = computeProfileUpdates({
      selectedRole,
      selectedOrg,
      selectedWarehouse,
      currentRole,
      currentOrganization,
      currentWarehouse,
    });

    if (params.warehouse && selectedWarehouse) {
      localStorage.setItem("currentWarehouse", JSON.stringify(selectedWarehouse));
    }

    return params;
  }, [selectedRole, currentRole, selectedOrg, currentOrganization, selectedWarehouse, currentWarehouse]);

  const saveConfigurationDefaults = useCallback(
    async (languageChanged: boolean) => {
      const getClientId = () => {
        let clientId = "0";

        // If staying on the same role, use the current role's client ID (most reliable)
        if (selectedRole?.value === currentRole?.id) {
          clientId = currentRole?.client || currentClient?.id || "0";
        } else {
          const role = orderedRoles.find((r) => r.id === selectedRole?.value);
          clientId = role?.client || currentClient?.id || "0";
        }

        if (clientId === "System") {
          return "0";
        }
        return clientId;
      };

      const clientId = getClientId();

      if (saveAsDefault) {
        await onSetDefaultConfiguration({
          defaultRole: selectedRole?.value,
          defaultWarehouse: selectedWarehouse?.value,
          organization: selectedOrg?.value,
          language: selectedLanguage?.id,
          client: clientId,
        });
      } else if (languageChanged) {
        // If language changed but saveAsDefault is false, we still want to persist the language choice
        // so the backend serves the correct localized content on next load.
        // We use the current values for others to avoid changing them if they weren't meant to be defaults.
        await onSetDefaultConfiguration({
          defaultRole: currentRole?.id,
          defaultWarehouse: currentWarehouse?.id,
          organization: currentOrganization?.id,
          language: selectedLanguage?.id,
          client: currentClient?.id && currentClient.id !== "System" ? currentClient.id : "0",
        });
      }
    },
    [
      saveAsDefault,
      onSetDefaultConfiguration,
      selectedRole,
      selectedWarehouse,
      selectedOrg,
      selectedLanguage,
      currentRole,
      currentWarehouse,
      currentOrganization,
      currentClient,
      orderedRoles,
    ]
  );

  const submitPasswordSection = useCallback(async () => {
    const error = await submitPasswordChange({ currentPwd, newPwd, confirmPwd }, onPasswordChange);
    setPasswordError(resolvePasswordErrorMessage(error, { getLabel, t }));
    if (error) {
      return;
    }
    setCurrentPwd("");
    setNewPwd("");
    setConfirmPwd("");
    // Parity with Classic, which confirms the change with the UINAVBA_PasswordChanged message.
    toast.success(
      resolveCatalogLabel(PASSWORD_CHANGED_MESSAGE_CODE, "navigation.profile.passwordChangedSuccess", { getLabel, t })
    );
    handleClose();
  }, [currentPwd, newPwd, confirmPwd, onPasswordChange, getLabel, t, handleClose]);

  const translatedSections = useMemo(
    () =>
      sections.map((section) => {
        const labelKey = SECTION_LABEL_KEYS[section.id];
        return labelKey ? { ...section, label: t(labelKey) } : section;
      }),
    [sections, t]
  );

  /** Current working context shown on hover of the profile button, as the Classic user button does. */
  const contextTooltip = useMemo(
    () =>
      buildProfileContextTooltip(
        {
          userName,
          role: currentRole,
          client: currentClient,
          organization: currentOrganization,
          warehouse: currentWarehouse,
        },
        { getLabel, t }
      ),
    [userName, currentRole, currentClient, currentOrganization, currentWarehouse, getLabel, t]
  );

  /**
   * Applies the role / organization / warehouse / language selection.
   *
   * Closes every open window, so it only runs once the unsaved-changes guard has let it
   * through.
   */
  const applyProfileConfiguration = useCallback(async () => {
    try {
      const params = getProfileUpdates();

      if (Object.keys(params).length > 0) {
        await changeProfile(params);
      }

      const languageChanged = selectedLanguage && selectedLanguage.value !== language;

      await saveConfigurationDefaults(!!languageChanged);
      onProfileApplied?.();

      cleanWindowState();
      handleClose();

      if (languageChanged) {
        // Force a hard reload to ensure all metadata and cached resources are refreshed with the new language.
        // The user already answered the unsaved-changes modal, so the native unload dialog
        // must not ask a second time.
        setBypassUnloadWarning(true);
        onLanguageChange(selectedLanguage?.value as Language);
        window.location.reload();
      }
    } catch (error) {
      logger.warn("Error changing role, warehouse, or saving default configuration:", error);
      // Surface the failure instead of silently swallowing it: the backend save can fail
      // (e.g. it returns an unparseable/empty response) and the modal must not appear dead.
      toast.error(t("navigation.profile.configSaveError"));
    }
  }, [
    t,
    handleClose,
    getProfileUpdates,
    changeProfile,
    selectedLanguage,
    language,
    saveConfigurationDefaults,
    onProfileApplied,
    cleanWindowState,
    setBypassUnloadWarning,
    onLanguageChange,
    logger,
  ]);

  const handleSave = useCallback(async () => {
    if (currentSection === PROFILE_SECTIONS.PASSWORD) {
      await submitPasswordSection();
      return;
    }
    guard(() => {
      applyProfileConfiguration();
    });
  }, [currentSection, submitPasswordSection, guard, applyProfileConfiguration]);

  const isSaveDisabled = useMemo(() => {
    if (currentSection === PROFILE_SECTIONS.PASSWORD) {
      return !currentPwd || !newPwd || !confirmPwd;
    }

    if (!selectedRole) {
      return true;
    }

    const roleChanged = selectedRole && selectedRole?.value !== currentRole?.id;
    const orgChanged = selectedOrg && selectedOrg?.value !== currentOrganization?.id;
    const warehouseChanged = selectedWarehouse && selectedWarehouse?.value !== currentWarehouse?.id;
    const languageChanged = selectedLanguage && selectedLanguage?.value !== language;

    const somethingChanged = roleChanged || orgChanged || warehouseChanged || languageChanged || saveAsDefault;

    return !somethingChanged;
  }, [
    currentSection,
    currentPwd,
    newPwd,
    confirmPwd,
    currentRole?.id,
    currentOrganization?.id,
    currentWarehouse?.id,
    language,
    saveAsDefault,
    selectedRole,
    selectedOrg,
    selectedWarehouse,
    selectedLanguage,
  ]);

  const handleLanguageChange = useCallback(
    (_event: React.SyntheticEvent<Element, Event>, value: Option | null) => {
      if (value) {
        setSelectedLanguage(value);
        setLanguageFlags(getFlag(value.value as Language));
      }
    },
    [getFlag]
  );

  return (
    <div>
      <Tooltip title={contextTooltip} multiline disabled={Boolean(anchorEl)} data-testid="Tooltip__75987a">
        <IconButton onClick={handleClick} className="w-10 h-10" ariaLabel={userName} data-testid="profile-menu-button">
          {icon}
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        onClose={handleClose}
        className="w-[20.75rem]"
        dialogLabel={t("navigation.profile.profileLabel")}
        initialFocusSelector={`#${ROLE_SELECT_ID}`}
        data-testid="Menu__75987a">
        <UserProfile
          photoUrl={userPhotoUrl}
          name={userName}
          email={userEmail}
          onBeforeSignOff={closeSsoSession}
          data-testid="UserProfile__75987a"
        />
        <div style={styles.toggleSectionStyles}>
          <ToggleSection
            sections={translatedSections}
            currentSection={currentSection}
            onToggle={handleToggle}
            data-testid="ToggleSection__75987a"
          />
        </div>
        <SelectorList
          section={currentSection}
          onRoleChange={handleRoleChange}
          onOrgChange={handleOrgChange}
          onWarehouseChange={handleWarehouseChange}
          onLanguageChange={handleLanguageChange}
          roles={orderedRoles}
          selectedRole={selectedRole}
          selectedClient={selectedClient}
          selectedOrg={selectedOrg}
          selectedWarehouse={selectedWarehouse}
          languages={languages}
          selectedLanguage={selectedLanguage}
          saveAsDefault={saveAsDefault}
          onSaveAsDefaultChange={onSaveAsDefaultChange}
          translations={translations}
          languagesFlags={languagesFlags}
          currentPwd={currentPwd}
          newPwd={newPwd}
          confirmPwd={confirmPwd}
          onCurrentPwdChange={setCurrentPwd}
          onNewPwdChange={setNewPwd}
          onConfirmPwdChange={setConfirmPwd}
          passwordError={passwordError}
          onSubmitProfile={isSaveDisabled ? undefined : handleSave}
          data-testid="SelectorList__75987a"
        />
        <div style={styles.buttonContainerStyles}>
          <Button className="flex-[1_0_0]" variant="outlined" onClick={handleClose} data-testid="Button__75987a">
            {t("common.cancel")}
          </Button>
          <Button
            className="flex-[1_0_0]"
            variant="filled"
            startIcon={<CheckCircle fill={theme.palette.baselineColor.neutral[0]} data-testid="CheckCircle__75987a" />}
            onClick={handleSave}
            disabled={isSaveDisabled}
            data-testid="profile-save-button">
            {t("common.save")}
          </Button>
        </div>
        {currentSection === PROFILE_SECTIONS.PROFILE && (
          <SsoLinkSection
            config={ssoConfig}
            onLinkProvider={startLink}
            onLinkAuth0={startAuth0Link}
            data-testid="SsoLinkSection__75987a"
          />
        )}
      </Menu>
    </div>
  );
};

export default ProfileModal;
