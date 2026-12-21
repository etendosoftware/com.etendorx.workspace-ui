"use client";
import { useCallback, useState, useEffect } from "react";
import type { LoginProps } from "../types";
import { useTranslation } from "../../../hooks/useTranslation";
import "./Login.css";
import Input from "../Input";
import Button from "@workspaceui/componentlibrary/src/components/Button/Button";
import Spinner from "@workspaceui/componentlibrary/src/components/Spinner";
import UserIcon from "../../../../ComponentLibrary/src/assets/icons/user.svg";
import LockIcon from "../../../../ComponentLibrary/src/assets/icons/lock.svg";
import Version from "@workspaceui/componentlibrary/src/components/Version";
import { useUserStore } from "@/stores/userStore";
import { useSSO } from "../../../hooks/useSSO";
import ProviderIconButtons from "../../SSO/ProviderIconButtons";
import BrandLogo from "../../Branding/BrandLogo";
import { NO_LOGIN_BRANDING } from "@/utils/branding/loginBranding";

/** How long a login error stays on screen, with a bar that empties meanwhile. */
const ERROR_DISPLAY_MS = 7000;
const PROGRESS_INTERVAL_MS = 50;
const FULL_PROGRESS = 100;
const PROGRESS_STEPS = ERROR_DISPLAY_MS / PROGRESS_INTERVAL_MS;

/** Header of the card: a configured logo is centered; the Etendo logo and title stay on the left, as before. */
const getHeaderAlignmentClass = (showsCompanyLogo: boolean) => (showsCompanyLogo ? "justify-center" : "");

export default function Login({ title, onSubmit, branding = NO_LOGIN_BRANDING }: LoginProps) {
  const { config, startAuth0, startMiddleware } = useSSO({ autoCallback: true });
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [progressWidth, setProgressWidth] = useState(0);
  const [showErrorMessage, setShowErrorMessage] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { t } = useTranslation();
  const [failedCompanyLogoUrl, setFailedCompanyLogoUrl] = useState<string | null>(null);
  const showsCompanyLogo = Boolean(branding.companyLogoUrl) && branding.companyLogoUrl !== failedCompanyLogoUrl;

  const loginErrorText = useUserStore((s) => s.loginErrorText);
  const loginErrorDescription = useUserStore((s) => s.loginErrorDescription);
  const setLoginErrorText = useUserStore((s) => s.setLoginErrorText);
  const setLoginErrorDescription = useUserStore((s) => s.setLoginErrorDescription);

  const dismissLoginError = useCallback(() => {
    setShowErrorMessage(false);
    setLoginErrorText("");
    setLoginErrorDescription("");
  }, [setLoginErrorText, setLoginErrorDescription]);

  useEffect(() => {
    if (!loginErrorText) {
      return;
    }
    setShowErrorMessage(true);
    setProgressWidth(FULL_PROGRESS);

    // The steps are counted here, not in a state updater: React may run an updater while rendering, and the store
    // must not change during a render.
    let remainingSteps = PROGRESS_STEPS;
    const timer = setInterval(() => {
      remainingSteps -= 1;
      setProgressWidth((remainingSteps / PROGRESS_STEPS) * FULL_PROGRESS);
      if (remainingSteps === 0) {
        clearInterval(timer);
        dismissLoginError();
      }
    }, PROGRESS_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      dismissLoginError();
    };
  }, [loginErrorText, dismissLoginError]);

  const handleUsernameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setUsername(e.currentTarget.value),
    []
  );

  const handlePasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.currentTarget.value),
    []
  );

  const handleSubmit = useCallback<React.FormEventHandler>(
    async (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIsLoading(true);
      try {
        await onSubmit(username, password);
      } finally {
        setIsLoading(false);
      }
    },
    [onSubmit, password, username]
  );

  return (
    <div className="bg-login flex flex-1 items-center justify-center pb-[10vh] flex-column">
      {/* Only the card is centered: the error hangs below it, so showing it does not move the card. */}
      <div className="relative" data-testid="Login__cardAnchor">
        <div className="w-100 bg-(--color-baseline-0) border border-(--color-transparent-neutral-10) rounded-xl overflow-hidden shadow-[0px_4px_10px_0px_var(--color-transparent-neutral-10)]">
          <div
            className={`h-14 flex items-center gap-2 px-6 bg-(--color-baseline-10) border-b border-(--color-transparent-neutral-10) ${getHeaderAlignmentClass(showsCompanyLogo)}`}
            data-testid="Login__header">
            <BrandLogo
              src={branding.companyLogoUrl}
              href={branding.companyLinkUrl}
              alt={t("login.companyLogo")}
              className="h-10"
              onLoadError={() => setFailedCompanyLogoUrl(branding.companyLogoUrl)}
              fallback={
                <>
                  <div className="logo h-8 w-8" />
                  <div className="font-inter font-semibold text-sm text-(--color-baseline-100) leading-[20px] tracking-[0.15px] align-middle">
                    {title}
                  </div>
                </>
              }
              data-testid="Login__companyLogo"
            />
          </div>
          <form className="py-6 px-8" onSubmit={handleSubmit} noValidate>
            <div className="font-inter text-(--color-baseline-100) font-semibold text-2xl leading-7 tracking-normal">
              {t("login.title")}
            </div>
            <div className="font-inter text-(--color-transparent-neutral-70) font-medium text-xs leading-4 tracking-normal mt-1 mb-3">
              {t("login.subtitle")}
            </div>

            <Input
              icon={UserIcon}
              label={t("login.fields.username.placeholder")}
              required
              type="text"
              name="username"
              id="username"
              value={username}
              onChange={handleUsernameChange}
              autoComplete="username"
              data-testid="Input__602739"
            />

            <div className="my-2" />

            <Input
              icon={LockIcon}
              label={t("login.fields.password.placeholder")}
              required
              type="password"
              name="password"
              id="password"
              value={password}
              onChange={handlePasswordChange}
              autoComplete="current-password"
              data-testid="Input__602739"
            />

            <Button
              type="submit"
              className="mt-6"
              size="large"
              disabled={!username || !password || isLoading}
              data-testid="login-submit-button">
              {isLoading ? (
                <Spinner size={20} color="inherit" data-testid="Spinner__602739" />
              ) : (
                t("login.buttons.submit")
              )}
            </Button>

            {config?.enabled && (
              <>
                <div className="relative flex items-center my-4">
                  <div className="flex-grow border-t border-(--color-transparent-neutral-10)" />
                  <span className="font-inter font-medium text-xs leading-4 tracking-normal mx-4 border-(--color-transparent-neutral-70)">
                    {t("login.sso.divider")}
                  </span>
                  <div className="flex-grow border-t border-(--color-transparent-neutral-10)" />
                </div>

                {config.authType === "Auth0" && (
                  <Button
                    variant="outlined"
                    type="button"
                    size="large"
                    onClick={startAuth0}
                    data-testid="Button__602739">
                    {t("login.sso.buttons.auth0")}
                  </Button>
                )}

                {config.authType === "Middleware" && (
                  <ProviderIconButtons
                    providers={config.providers}
                    onSelect={startMiddleware}
                    data-testid="ProviderIconButtons__602739"
                  />
                )}
              </>
            )}
          </form>
          <div className="flex justify-center px-8">
            <BrandLogo
              src={branding.itServiceLogoUrl}
              href={branding.itServiceLinkUrl}
              alt={t("login.itServiceLogo")}
              className="h-10 mb-4"
              data-testid="Login__itServiceLogo"
            />
          </div>
          <Version
            title={`Copyright © 2021-${new Date().getFullYear()} FUTIT SERVICES, S.L.\n${t("common.version")} ${process.env.NEXT_PUBLIC_APP_VERSION}`}
            customClassNameSpan="mt-0 mb-6 whitespace-pre-line"
            data-testid="Version__602739"
          />
        </div>
        {showErrorMessage && (
          <div className="absolute left-0 top-full w-100 mt-4 p-4 bg-(--color-baseline-0) border border-(--color-error-main) rounded-lg max-w-md shadow-[0px_4px_10px_0px_var(--color-transparent-neutral-10)]">
            <div className="font-inter font-semibold text-sm text-(--color-error-main) leading-5 mb-2">
              {loginErrorText}
            </div>
            <div className="font-inter font-normal text-xs text-(--color-transparent-neutral-70) leading-4 mb-3">
              {loginErrorDescription}
            </div>
            <div className="w-full bg-(--color-transparent-neutral-10) rounded-full h-1">
              <div
                className="bg-(--color-error-main) h-1 rounded-full transition-all duration-50 ease-linear"
                style={{ width: `${progressWidth}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
