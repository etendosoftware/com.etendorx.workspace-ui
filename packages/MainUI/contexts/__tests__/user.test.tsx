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

import { useContext } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import UserProvider, { SERVER_ERROR_TOAST_ID, UserContext } from "../user";
import { useUserStore } from "@/stores/userStore";
import { login as doLogin, logout as doLogout } from "@workspaceui/api-client/src/api/authentication";
import { changePassword as doChangePassword } from "@workspaceui/api-client/src/api/changePassword";
import { getSession } from "@workspaceui/api-client/src/api/getSession";
import { getPreferences } from "@workspaceui/api-client/src/api/getPreferences";
import { Metadata } from "@workspaceui/api-client/src/api/metadata";
import { datasource } from "@workspaceui/api-client/src/api/datasource";
import { CopilotClient } from "@workspaceui/api-client/src/api/copilot/client";
import { toast } from "sonner";
import { DEFAULT_PASSWORD_EXPIRED_ERROR, ERP_ERROR_CODE_HEADER } from "@/utils/session/constants";
import { resetSessionState } from "@/utils/session/resetSessionState";
import { openStartPage } from "@/utils/session/startPage";
import { getLogoutRedirectUrl } from "@/utils/preferences/classicPreferences";

const mockRouterPush = jest.fn();

// ── Mocks ─────────────────────────────────────────────────────────────────

// jest.setup.js mocks @/contexts/user globally; we need the real provider here.
jest.unmock("@/contexts/user");

jest.mock("@workspaceui/api-client/src/api/authentication", () => ({
  login: jest.fn(),
  logout: jest.fn(),
  refreshToken: jest.fn(),
}));
jest.mock("@workspaceui/api-client/src/api/getSession", () => ({ getSession: jest.fn() }));
jest.mock("@workspaceui/api-client/src/api/getPreferences", () => ({ getPreferences: jest.fn() }));
jest.mock("@workspaceui/api-client/src/api/changeProfile", () => ({ changeProfile: jest.fn() }));
jest.mock("@workspaceui/api-client/src/api/changePassword", () => ({ changePassword: jest.fn() }));
jest.mock("@workspaceui/api-client/src/api/defaultConfig", () => ({ setDefaultConfiguration: jest.fn() }));
jest.mock("@workspaceui/api-client/src/api/constants", () => ({
  HTTP_CODES: { UNAUTHORIZED: 401, INTERNAL_SERVER_ERROR: 500 },
}));
jest.mock("@workspaceui/api-client/src/api/metadata", () => ({
  Metadata: { setToken: jest.fn(), registerInterceptor: jest.fn(() => jest.fn()) },
}));
jest.mock("@workspaceui/api-client/src/api/datasource", () => ({
  datasource: { setToken: jest.fn(), registerInterceptor: jest.fn(() => jest.fn()) },
}));
jest.mock("@workspaceui/api-client/src/api/copilot/client", () => ({
  CopilotClient: { setToken: jest.fn(), registerInterceptor: jest.fn(() => jest.fn()) },
}));
/** Language configured on the user record. */
const USER_LANGUAGE = "en_US";
/** Language the backend resolved for the session, used when the user has none of their own. */
const SESSION_LANGUAGE = "es_ES";

// The stored language is mutable so the tests can start from a session that has none yet, which is
// when updateSessionInfo has to pick one.
let mockLanguage: string | null = USER_LANGUAGE;
const mockSetLanguage = jest.fn();
jest.mock("@/contexts/language", () => ({
  useLanguage: () => ({ language: mockLanguage, setLanguage: mockSetLanguage }),
}));
jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock("@/utils/propertyStore", () => ({
  savePreferences: jest.fn(),
  clearPreferences: jest.fn(),
}));
jest.mock("@/utils/session/resetSessionState", () => ({ resetSessionState: jest.fn() }));
jest.mock("@/utils/session/startPage", () => ({ openStartPage: jest.fn() }));
jest.mock("@/utils/preferences/classicPreferences", () => ({
  ...jest.requireActual("@/utils/preferences/classicPreferences"),
  getLogoutRedirectUrl: jest.fn(),
}));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() } }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockRouterPush }) }));

// The login screen is the only thing rendered while logged out, so it doubles
// as the entry point to trigger login() from within the provider tree.
jest.mock("@/screens/Login", () => {
  const ReactLib = require("react");
  const MockLoginScreen = () => {
    const { UserContext: Ctx } = require("../user");
    const ctx = ReactLib.useContext(Ctx);
    return ReactLib.createElement(
      "button",
      { "data-testid": "trigger-login", onClick: () => ctx.login("user", "pass") },
      "login"
    );
  };
  return { __esModule: true, default: MockLoginScreen };
});

// Stands in for the mandatory password-change screen, exposing the context action it submits and
// surfacing the rejection the way the real screen does (caught and rendered, never re-thrown).
jest.mock("@/screens/ForcePasswordChange", () => {
  const ReactLib = require("react");
  const MockForcePasswordChangeScreen = () => {
    const { UserContext: Ctx } = require("../user");
    const ctx = ReactLib.useContext(Ctx);
    const [error, setError] = ReactLib.useState("");
    const submit = async () => {
      try {
        await ctx.completeExpiredPasswordChange({ newPwd: NEW_PASSWORD, confirmPwd: NEW_PASSWORD });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    };
    return ReactLib.createElement(
      "button",
      { "data-testid": "trigger-password-change", onClick: submit },
      error || "change"
    );
  };
  return { __esModule: true, default: MockForcePasswordChangeScreen };
});

// ── Helpers ─────────────────────────────────────────────────────────────────

const NEW_PASSWORD = "Str0ng-P4ss!";
/** Test id of the button that logs out as the profile menu does. */
const MANUAL_LOGOUT_ID = "trigger-manual-logout";

/** Response-like object exposing only what the interceptor reads. */
const erpResponse = (status: number, url: string, errorCode?: string) => ({
  status,
  url,
  headers: { get: (name: string) => (name === ERP_ERROR_CODE_HEADER ? (errorCode ?? null) : null) },
});

const makeSessionResponse = (passwordExpired = false, userLanguage: string | null = USER_LANGUAGE) => ({
  user: { id: "u1", name: "John", client$_identifier: "john@acme.com", image: "", defaultLanguage: userLanguage },
  attributes: {},
  currentClient: { id: "c1", name: "Acme" },
  currentOrganization: { id: "o1", name: "Org" },
  currentRole: { id: "r1", name: "Admin" },
  currentWarehouse: { id: "w1", name: "WH" },
  roles: [],
  currentLanguage: SESSION_LANGUAGE,
  languages: {},
  passwordExpired,
});

/** A deferred promise whose resolution can be controlled from the test. */
const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

function Dashboard() {
  const ctx = useContext(UserContext);
  return (
    <div data-testid="dashboard">
      <button type="button" data-testid="trigger-logout" onClick={() => ctx.logout()}>
        logout
      </button>
      <button type="button" data-testid={MANUAL_LOGOUT_ID} onClick={() => ctx.logout({ manual: true })}>
        manual logout
      </button>
    </div>
  );
}

const renderProvider = () =>
  render(
    <UserProvider>
      <Dashboard />
    </UserProvider>
  );

describe("UserProvider auth UX", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockLanguage = USER_LANGUAGE;
    useUserStore.setState({
      token: null,
      currentRole: undefined,
      prevRole: undefined,
      roles: [],
      passwordExpired: false,
      loginErrorText: "",
      loginErrorDescription: "",
    });
    (getPreferences as jest.Mock).mockResolvedValue({});
    (doLogin as jest.Mock).mockResolvedValue({ token: "jwt-token" });
  });

  it("keeps the SessionLoading gate until the session is loaded after login", async () => {
    const deferred = createDeferred<ReturnType<typeof makeSessionResponse>>();
    (getSession as jest.Mock).mockReturnValue(deferred.promise);

    renderProvider();

    // Logged out: the login screen (trigger) is shown, not the dashboard.
    const trigger = await screen.findByTestId("trigger-login");
    expect(screen.queryByTestId("dashboard")).toBeNull();

    fireEvent.click(trigger);

    // While getSession is in flight the loader is shown and the dashboard is not.
    expect(await screen.findByTestId("SessionLoading__container")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard")).toBeNull();

    // Once the session resolves, the dashboard replaces the loader.
    deferred.resolve(makeSessionResponse());
    expect(await screen.findByTestId("dashboard")).toBeInTheDocument();
    expect(screen.queryByTestId("SessionLoading__container")).toBeNull();
  });

  it("clears every client token on logout and never re-throws when the backend fails", async () => {
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse());
    (doLogout as jest.Mock).mockRejectedValue(new Error("network down"));

    renderProvider();

    fireEvent.click(await screen.findByTestId("trigger-login"));
    const logoutButton = await screen.findByTestId("trigger-logout");

    // Ignore the setToken calls made during login; only assert the logout ones.
    (Metadata.setToken as jest.Mock).mockClear();
    (datasource.setToken as jest.Mock).mockClear();
    (CopilotClient.setToken as jest.Mock).mockClear();

    fireEvent.click(logoutButton);

    // Back to the logged-out screen even though doLogout rejected.
    expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
    expect(Metadata.setToken).toHaveBeenCalledWith("");
    expect(datasource.setToken).toHaveBeenCalledWith("");
    expect(CopilotClient.setToken).toHaveBeenCalledWith("");
    expect(useUserStore.getState().token).toBeNull();
  });

  it("resets the session state and revokes the token it held on logout", async () => {
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse());
    (doLogout as jest.Mock).mockResolvedValue(undefined);

    renderProvider();

    fireEvent.click(await screen.findByTestId("trigger-login"));
    fireEvent.click(await screen.findByTestId("trigger-logout"));

    expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
    expect(resetSessionState).toHaveBeenCalledTimes(1);
    expect(doLogout).toHaveBeenCalledWith("jwt-token");
  });
});

describe("UserProvider classic session preferences", () => {
  const REDIRECT_URL = "https://www.example.com/bye";
  const assign = jest.fn();
  const originalLocation = window.location;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    useUserStore.setState({ token: null, currentRole: undefined, passwordExpired: false });
    (getPreferences as jest.Mock).mockResolvedValue({});
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse());
    (doLogin as jest.Mock).mockResolvedValue({ token: "jwt-token" });
    (doLogout as jest.Mock).mockResolvedValue(undefined);
    (getLogoutRedirectUrl as jest.Mock).mockReturnValue(REDIRECT_URL);
    Object.defineProperty(window, "location", { configurable: true, value: { ...originalLocation, assign } });
  });

  afterAll(() => {
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  });

  /** Logs in through the login screen and waits for the app. */
  const loginAndWait = async () => {
    renderProvider();
    fireEvent.click(await screen.findByTestId("trigger-login"));
    await screen.findByTestId("dashboard");
  };

  it("opens the start page once, right after a login", async () => {
    await loginAndWait();
    await waitFor(() => expect(openStartPage).toHaveBeenCalledTimes(1));
  });

  it("does not open the start page when the session is restored without a login", async () => {
    useUserStore.setState({ token: "stored-token" });
    renderProvider();
    await screen.findByTestId("dashboard");
    expect(openStartPage).not.toHaveBeenCalled();
  });

  it("goes to LogoutRedirectURL after a manual logout", async () => {
    await loginAndWait();
    fireEvent.click(screen.getByTestId(MANUAL_LOGOUT_ID));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(REDIRECT_URL));
    expect(doLogout).toHaveBeenCalledWith("jwt-token");
    expect(toast.info).toHaveBeenCalledWith("login.logoutRedirect");
  });

  it("stays on the login screen after an automatic logout", async () => {
    await loginAndWait();
    fireEvent.click(screen.getByTestId("trigger-logout"));
    expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
    expect(getLogoutRedirectUrl).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("stays on the login screen after a manual logout without the preference", async () => {
    (getLogoutRedirectUrl as jest.Mock).mockReturnValue(undefined);
    await loginAndWait();
    fireEvent.click(screen.getByTestId(MANUAL_LOGOUT_ID));
    expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("UserProvider expired password gate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockLanguage = USER_LANGUAGE;
    useUserStore.setState({
      token: null,
      currentRole: undefined,
      prevRole: undefined,
      roles: [],
      passwordExpired: false,
      loginErrorText: "",
      loginErrorDescription: "",
    });
    (getPreferences as jest.Mock).mockResolvedValue({});
    (doLogin as jest.Mock).mockResolvedValue({ token: "jwt-token" });
  });

  /** Logs in with a session that reports the password as expired. */
  const loginWithExpiredPassword = async () => {
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(true));
    renderProvider();
    fireEvent.click(await screen.findByTestId("trigger-login"));
    return screen.findByTestId("trigger-password-change");
  };

  it("replaces the app with the mandatory change screen when the password is expired", async () => {
    await loginWithExpiredPassword();

    expect(screen.queryByTestId("dashboard")).toBeNull();
    expect(useUserStore.getState().passwordExpired).toBe(true);
  });

  it.each([
    ["keeps the menu logo of the session client, so the sidebar shows it", { id: "img1", version: 1 }],
    ["shows the Etendo logo when the session has no menu logo", undefined],
  ])("%s (ETC-122)", async (_case, companyLogo) => {
    // The logo of a previous role is replaced by the one of the new session
    useUserStore.setState({ companyLogo: { id: "previous", version: 0 } });
    (getSession as jest.Mock).mockResolvedValue({ ...makeSessionResponse(), companyLogo });
    renderProvider();
    fireEvent.click(await screen.findByTestId("trigger-login"));

    await waitFor(() => expect(getSession).toHaveBeenCalled());
    await waitFor(() => expect(useUserStore.getState().companyLogo).toEqual(companyLogo ?? null));
  });

  it("grants access after the password is changed successfully", async () => {
    const trigger = await loginWithExpiredPassword();

    // The reload triggered by the change reports the password as valid again.
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(false));
    fireEvent.click(trigger);

    expect(await screen.findByTestId("dashboard")).toBeInTheDocument();
    expect(doChangePassword).toHaveBeenCalledWith({
      currentPwd: "pass",
      newPwd: NEW_PASSWORD,
      confirmPwd: NEW_PASSWORD,
    });
    expect(useUserStore.getState().passwordExpired).toBe(false);
  });

  it("confirms the change and lands on the home page", async () => {
    const trigger = await loginWithExpiredPassword();
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(false));

    fireEvent.click(trigger);

    await screen.findByTestId("dashboard");
    expect(toast.success).toHaveBeenCalledWith("navigation.profile.passwordChangedSuccess");
    expect(mockRouterPush).toHaveBeenCalledWith("/");
  });

  it("opens the gate even if the refreshed session still reported the password as expired", async () => {
    const trigger = await loginWithExpiredPassword();

    fireEvent.click(trigger);

    expect(await screen.findByTestId("dashboard")).toBeInTheDocument();
    expect(useUserStore.getState().passwordExpired).toBe(false);
  });

  it("keeps the change screen open when the change fails", async () => {
    const trigger = await loginWithExpiredPassword();
    (doChangePassword as jest.Mock).mockRejectedValue(new Error("CPPasswordNotStrongEnough"));

    fireEvent.click(trigger);

    expect(await screen.findByTestId("trigger-password-change")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard")).toBeNull();
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it("does not log the user out on the 401 the backend returns while the password is expired", async () => {
    await loginWithExpiredPassword();

    const interceptor = (Metadata.registerInterceptor as jest.Mock).mock.calls[0][0];
    const blocked = erpResponse(401, "https://erp/sws/com.etendoerp.metadata.meta/window/123");

    expect(interceptor(blocked)).toBe(blocked);
    expect(await screen.findByTestId("trigger-password-change")).toBeInTheDocument();
    expect(useUserStore.getState().token).toBe("jwt-token");
    expect(useUserStore.getState().loginErrorText).toBe("");
  });

  it("logs out with the expired-password reason when the password expires mid-session", async () => {
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(false));
    renderProvider();
    fireEvent.click(await screen.findByTestId("trigger-login"));
    await screen.findByTestId("dashboard");

    const interceptor = (Metadata.registerInterceptor as jest.Mock).mock.calls[0][0];
    interceptor(erpResponse(401, "https://erp/meta/session", DEFAULT_PASSWORD_EXPIRED_ERROR));

    expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
    expect(useUserStore.getState().loginErrorText).toBe("login.errors.passwordExpired.title");
    expect(useUserStore.getState().loginErrorDescription).toBe("login.errors.passwordExpired.description");
  });

  it("still uses the generic message for a 401 without the expired-password code", async () => {
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(false));
    renderProvider();
    fireEvent.click(await screen.findByTestId("trigger-login"));
    await screen.findByTestId("dashboard");

    const interceptor = (Metadata.registerInterceptor as jest.Mock).mock.calls[0][0];
    interceptor(erpResponse(401, "https://erp/meta/session"));

    expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
    expect(useUserStore.getState().loginErrorText).toBe("login.errors.defaultLogout.title");
  });

  describe("session rule on failed responses", () => {
    /** Logs in with a valid password and returns the interceptor registered on the metadata client. */
    const loginAndGetInterceptor = async () => {
      (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(false));
      renderProvider();
      fireEvent.click(await screen.findByTestId("trigger-login"));
      await screen.findByTestId("dashboard");
      return (Metadata.registerInterceptor as jest.Mock).mock.calls[0][0];
    };

    it("shows a server error in a toast and keeps the session open", async () => {
      const interceptor = await loginAndGetInterceptor();

      interceptor(erpResponse(500, "https://erp/meta/menu"));

      expect(toast.error).toHaveBeenCalledWith("errors.internalServerError.title", {
        id: SERVER_ERROR_TOAST_ID,
        description: "errors.internalServerError.description",
      });
      expect(screen.getByTestId("dashboard")).toBeInTheDocument();
      expect(useUserStore.getState().token).toBe("jwt-token");
      expect(doLogout).not.toHaveBeenCalled();
    });

    it("does not show the toast when the screen shows its own error", async () => {
      const interceptor = await loginAndGetInterceptor();

      interceptor(erpResponse(500, "https://erp/api/datasource"), { handlesOwnError: true });

      expect(toast.error).not.toHaveBeenCalled();
      expect(useUserStore.getState().token).toBe("jwt-token");
    });

    it("closes the session on a 401 from any service, including the ones a 500 never closed", async () => {
      const interceptor = await loginAndGetInterceptor();

      interceptor(erpResponse(401, "https://erp/meta/window/123"), { handlesOwnError: true });

      expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
      expect(useUserStore.getState().loginErrorText).toBe("login.errors.defaultLogout.title");
    });

    it("closes the session only once for a burst of rejected requests", async () => {
      const interceptor = await loginAndGetInterceptor();

      interceptor(erpResponse(401, "https://erp/meta/menu"));
      interceptor(erpResponse(401, "https://erp/meta/preferences"));

      expect(await screen.findByTestId("trigger-login")).toBeInTheDocument();
      expect(doLogout).toHaveBeenCalledTimes(1);
    });

    it("leaves a 403 to the screen that made the request", async () => {
      const interceptor = await loginAndGetInterceptor();

      interceptor(erpResponse(403, "https://erp/meta/window/123"));

      expect(toast.error).not.toHaveBeenCalled();
      expect(useUserStore.getState().token).toBe("jwt-token");
    });
  });

  it("goes directly to the app when the password is valid", async () => {
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(false));
    renderProvider();

    fireEvent.click(await screen.findByTestId("trigger-login"));

    expect(await screen.findByTestId("dashboard")).toBeInTheDocument();
    expect(screen.queryByTestId("trigger-password-change")).toBeNull();
  });
});

// The language drives the backend message dictionary (see useBackendLabels): without one it is
// never fetched and every ERP message code stays unresolved.
describe("UserProvider session language", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockLanguage = null;
    useUserStore.setState({
      token: null,
      currentRole: undefined,
      prevRole: undefined,
      roles: [],
      passwordExpired: false,
      loginErrorText: "",
      loginErrorDescription: "",
    });
    (getPreferences as jest.Mock).mockResolvedValue({});
    (doLogin as jest.Mock).mockResolvedValue({ token: "jwt-token" });
  });

  /** Logs in with a session whose user has the given default language, null meaning none. */
  const loginWithUserLanguage = async (userLanguage: string | null) => {
    (getSession as jest.Mock).mockResolvedValue(makeSessionResponse(false, userLanguage));
    renderProvider();
    fireEvent.click(await screen.findByTestId("trigger-login"));
    await screen.findByTestId("dashboard");
  };

  it("adopts the language configured on the user record", async () => {
    await loginWithUserLanguage(USER_LANGUAGE);

    expect(mockSetLanguage).toHaveBeenCalledWith(USER_LANGUAGE);
  });

  it("falls back to the session language when the user has none of their own", async () => {
    await loginWithUserLanguage(null);

    expect(mockSetLanguage).toHaveBeenCalledWith(SESSION_LANGUAGE);
  });

  it("keeps the language already chosen instead of overriding it", async () => {
    mockLanguage = USER_LANGUAGE;

    await loginWithUserLanguage(null);

    expect(mockSetLanguage).not.toHaveBeenCalled();
  });
});
