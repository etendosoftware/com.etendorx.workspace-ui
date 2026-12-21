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

import { useTranslation } from "@/hooks/useTranslation";
import { Checkbox, FormControl, FormControlLabel, Grid, Typography, styled } from "@mui/material";
import { InputPassword } from "@workspaceui/componentlibrary/src/components";
import Select from "@workspaceui/componentlibrary/src/components/Input/Select";
import type { Option } from "@workspaceui/componentlibrary/src/components/Input/Select/types";
import { Item } from "@workspaceui/componentlibrary/src/components/enums";
import { useMemo } from "react";
import ClientIcon from "../../../../ComponentLibrary/src/assets/icons/github.svg";
import LockOutlined from "../../../../ComponentLibrary/src/assets/icons/lock.svg";
import OrganizationIcon from "../../../../ComponentLibrary/src/assets/icons/user.svg";
import WarehouseIcon from "../../../../ComponentLibrary/src/assets/icons/warehouse.svg";
import RoleIcon from "../../../../ComponentLibrary/src/assets/icons/user-check.svg";
import type { SelectorListProps } from "../types";
import { useStyle } from "./styles";
import { useLanguage } from "@/contexts/language";
import type { Language } from "@/contexts/types";
import type { TranslationKeys } from "@workspaceui/componentlibrary/src/locales/types";
import { resolveCatalogLabel } from "@/utils/catalogLabel";
import { ROLE_SELECT_ID } from "../constants";
import { sortByName } from "../profileOrdering";
import { submitWithEnter } from "../submitWithEnter";

type PasswordField = "current" | "new" | "confirm";

const NEW_PASSWORD_AUTOCOMPLETE = "new-password";

/** Password fields, labelled with the `AD_MESSAGE` keys Classic uses (`ob-user-profile-widget.js`). */
const PASSWORD_FIELD_LABELS: Record<PasswordField, { code: string; fallbackKey: TranslationKeys }> = {
  current: { code: "UINAVBA_CurrentPwd", fallbackKey: "navigation.profile.currentPasswordLabel" },
  new: { code: "UINAVBA_NewPwd", fallbackKey: "navigation.profile.newPasswordLabel" },
  confirm: { code: "UINAVBA_ConfirmPwd", fallbackKey: "navigation.profile.confirmPasswordLabel" },
};

/** Out of the component: created on each render, it was mounted again when ticked and lost the focus. */
const CustomCheckbox = styled(Checkbox)(({ theme }) => ({
  "&.Mui-checked": {
    color: theme.palette.dynamicColor.main,
  },
}));

const isOptionEqualToValue = (option: Option, value: Option) => option.id === value.id;

const SelectorList: React.FC<SelectorListProps> = ({
  section,
  onRoleChange,
  onOrgChange,
  onWarehouseChange,
  roles,
  selectedRole,
  selectedClient,
  selectedOrg,
  selectedWarehouse,
  onLanguageChange,
  selectedLanguage,
  languages,
  saveAsDefault,
  onSaveAsDefaultChange,
  translations,
  languagesFlags,
  currentPwd,
  newPwd,
  confirmPwd,
  onCurrentPwdChange,
  onNewPwdChange,
  onConfirmPwdChange,
  passwordError,
  onSubmitProfile,
}) => {
  const { t } = useTranslation();
  const { styles, defaultFill } = useStyle();
  const { getFlag, getLabel } = useLanguage();
  const passwordLabel = (field: PasswordField) => {
    const { code, fallbackKey } = PASSWORD_FIELD_LABELS[field];
    return resolveCatalogLabel(code, fallbackKey, { getLabel, t });
  };
  const passwordFields: Array<{
    field: PasswordField;
    value: string;
    onChange: (value: string) => void;
    autoComplete: string;
  }> = [
    { field: "current", value: currentPwd, onChange: onCurrentPwdChange, autoComplete: "current-password" },
    { field: "new", value: newPwd, onChange: onNewPwdChange, autoComplete: NEW_PASSWORD_AUTOCOMPLETE },
    { field: "confirm", value: confirmPwd, onChange: onConfirmPwdChange, autoComplete: NEW_PASSWORD_AUTOCOMPLETE },
  ];

  const FlagEmoji = ({ flag }: { flag: string }) => <span style={styles.flagStyles}>{flag}</span>;

  const icons: { [key in Item]: React.ReactElement } = {
    // Every selector has an icon, so the values of the panel start at the same position.
    [Item.Role]: <RoleIcon fill={defaultFill} data-testid="RoleIcon__da17cd" />,
    [Item.Client]: <ClientIcon fill={defaultFill} data-testid="ClientIcon__da17cd" />,
    [Item.Organization]: <OrganizationIcon fill={defaultFill} data-testid="OrganizationIcon__da17cd" />,
    [Item.Warehouse]: <WarehouseIcon fill={defaultFill} data-testid="WarehouseIcon__da17cd" />,
    [Item.Language]: <FlagEmoji flag={languagesFlags} data-testid="FlagEmoji__da17cd" />,
  };

  const isSystem = selectedRole?.id === "0";

  const clientOptions = useMemo(() => {
    if (!selectedRole || isSystem) return [];

    const client = roles.find((r) => r.id === selectedRole.value)?.client;
    return client ? [{ title: client, value: client, id: client }] : [];
  }, [roles, selectedRole, isSystem]);

  const organizationOptions = useMemo(() => {
    if (!selectedRole || isSystem) {
      return [];
    }

    const role = roles.find((r) => r.id === selectedRole.value);
    if (!role) return [];

    return role.organizations.map((org) => ({
      title: org.name,
      value: org.id,
      id: org.id,
    }));
  }, [roles, selectedRole, isSystem]);

  const warehouses = useMemo(() => {
    if (selectedRole && !isSystem) {
      const role = roles.find((r) => r.id === selectedRole.value);
      const org = role?.organizations.find((o) => o.id === selectedOrg.value);

      if (org?.warehouses.length) {
        return org.warehouses;
      }

      const uniqueWarehousesMap = new Map();

      if (role) {
        for (const org of role.organizations) {
          for (const warehouse of org.warehouses) {
            uniqueWarehousesMap.set(warehouse.id, warehouse);
          }
        }
      }

      return sortByName(Array.from(uniqueWarehousesMap.values()));
    }
    return [];
  }, [roles, selectedRole, selectedOrg, isSystem]);

  const roleOptions = useMemo(
    () =>
      roles?.map((role) => ({
        title: role.name,
        value: role.id,
        id: role.id,
      })),
    [roles]
  );

  const warehouseOptions = useMemo(
    () =>
      isSystem
        ? []
        : warehouses.map((warehouse) => ({
            title: warehouse.name,
            value: warehouse.id,
            id: warehouse.id,
          })),
    [isSystem, warehouses]
  );

  const languageOptions = useMemo(
    () =>
      languages?.map((lang: { name: string; language: string; id: string }) => ({
        id: lang.id,
        title: lang.name,
        value: lang.language,
        iconLeft: getFlag(lang.language as Language),
      })),
    [languages, getFlag]
  );

  return (
    <div style={styles.selectorListStyles}>
      {section === "profile" && (
        <>
          <FormControl
            fullWidth
            style={styles.formStyle}
            onKeyDown={submitWithEnter(onSubmitProfile)}
            data-testid="FormControl__da17cd">
            <Select
              id={ROLE_SELECT_ID}
              title={t("navigation.profile.contextRole")}
              options={roleOptions}
              value={selectedRole}
              onChange={onRoleChange}
              iconLeft={icons[Item.Role]}
              isOptionEqualToValue={isOptionEqualToValue}
              typeToSelect
              disableClearable
              data-testid="Select__da17cd"
            />
            <Select
              id="client-select"
              title={t("navigation.profile.contextClient")}
              options={clientOptions}
              value={selectedClient}
              iconLeft={icons[Item.Client]}
              isOptionEqualToValue={isOptionEqualToValue}
              disabled={true}
              data-testid="Select__da17cd"
            />
            <Select
              id="organization-select"
              title={t("navigation.profile.contextOrganization")}
              options={organizationOptions}
              value={selectedOrg}
              onChange={onOrgChange}
              iconLeft={icons[Item.Organization]}
              isOptionEqualToValue={isOptionEqualToValue}
              disabled={!selectedClient || isSystem}
              typeToSelect
              disableClearable
              data-testid="Select__da17cd"
            />
            <Select
              id="warehouse-select"
              title={t("navigation.profile.contextWarehouse")}
              options={warehouseOptions}
              value={isSystem ? null : selectedWarehouse}
              onChange={onWarehouseChange}
              iconLeft={icons[Item.Warehouse]}
              disabled={!selectedOrg || isSystem}
              isOptionEqualToValue={isOptionEqualToValue}
              typeToSelect
              disableClearable
              data-testid="Select__da17cd"
            />
            <Select
              id="language-select"
              title={t("navigation.profile.contextLanguage")}
              options={languageOptions}
              value={selectedLanguage}
              onChange={onLanguageChange}
              iconLeft={icons[Item.Language]}
              isOptionEqualToValue={isOptionEqualToValue}
              typeToSelect
              disableClearable
              data-testid="Select__da17cd"
            />
          </FormControl>
          <FormControlLabel
            control={
              <CustomCheckbox
                size="small"
                checked={saveAsDefault}
                onChange={onSaveAsDefaultChange}
                data-testid="CustomCheckbox__da17cd"
              />
            }
            label={translations?.saveAsDefault}
            data-testid="FormControlLabel__da17cd"
          />
        </>
      )}
      {section === "password" && (
        <Grid data-testid="Grid__da17cd">
          <form action="#" autoComplete="off" className="flex flex-col gap-5">
            {passwordFields.map(({ field, value, onChange, autoComplete }) => (
              <InputPassword
                key={field}
                name={`profile-${field}-password`}
                label={passwordLabel(field)}
                showPasswordLabel={t("navigation.profile.showPassword")}
                hidePasswordLabel={t("navigation.profile.hidePassword")}
                value={value}
                setValue={onChange}
                leftIcon={<LockOutlined fill={defaultFill} data-testid="LockOutlined__da17cd" />}
                autoComplete={autoComplete}
                data-testid="InputPassword__da17cd"
              />
            ))}
            {passwordError && (
              <Typography variant="caption" color="error" display="block" role="alert" data-testid="Typography__da17cd">
                {passwordError}
              </Typography>
            )}
          </form>
        </Grid>
      )}
    </div>
  );
};

export default SelectorList;
