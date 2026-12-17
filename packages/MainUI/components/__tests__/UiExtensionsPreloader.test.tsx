import { render, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import UiExtensionsPreloader, { BROKEN_SCRIPTS_MESSAGE, isUiExtensionsAdmin } from "@/components/UiExtensionsPreloader";
import { useUserStore } from "@/stores/userStore";
import { loadUiExtensions } from "@/utils/processes/definition/uiExtensions";
import { getUiExtensionFailures } from "@/utils/processes/definition/uiExtensionFailures";

jest.mock("@/utils/processes/definition/uiExtensions", () => ({ loadUiExtensions: jest.fn() }));
jest.mock("@/utils/processes/definition/uiExtensionFailures", () => ({
  getUiExtensionFailures: jest.fn(),
  describeUiExtensionFailures: jest.fn(() => "mod/main.js (syntax: Unexpected token)"),
}));
jest.mock("@/stores/userStore", () => ({ useUserStore: jest.fn() }));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));

const CATALOG_TITLE = "Broken module scripts (catalog)";
const FALLBACK_KEY = "process.moduleScriptsBroken";
const mockGetLabel = jest.fn((key: string) => key);
jest.mock("@/contexts/language", () => ({ useLanguage: () => ({ getLabel: mockGetLabel }) }));
jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const mockedLoad = loadUiExtensions as jest.MockedFunction<typeof loadUiExtensions>;
const mockedFailures = getUiExtensionFailures as jest.MockedFunction<typeof getUiExtensionFailures>;
const mockedStore = useUserStore as unknown as jest.Mock;

interface Session {
  token: string | null;
  passwordExpired: boolean;
  currentRole?: { userLevel: string };
}

const withSession = (session: Session) =>
  mockedStore.mockImplementation((selector: (s: Session) => unknown) => selector(session));

const FAILURE = { javaPackage: "mod", path: "main.js", stage: "syntax" as const, message: "Unexpected token" };

describe("UiExtensionsPreloader", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLoad.mockResolvedValue([]);
    mockedFailures.mockReturnValue([]);
  });

  it("loads the extension scripts once the session is usable", async () => {
    withSession({ token: "token", passwordExpired: false });
    render(<UiExtensionsPreloader />);
    await waitFor(() => expect(mockedLoad).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("waits while there is no session or the password is expired", () => {
    withSession({ token: null, passwordExpired: false });
    render(<UiExtensionsPreloader />);
    withSession({ token: "token", passwordExpired: true });
    render(<UiExtensionsPreloader />);
    expect(mockedLoad).not.toHaveBeenCalled();
  });

  const renderAsAdministrator = async () => {
    mockedFailures.mockReturnValue([FAILURE]);
    withSession({ token: "token", passwordExpired: false, currentRole: { userLevel: " CO" } });
    render(<UiExtensionsPreloader />);
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
  };

  it("tells an administrator about broken scripts with the catalog text", async () => {
    mockGetLabel.mockImplementation((key: string) => (key === BROKEN_SCRIPTS_MESSAGE ? CATALOG_TITLE : key));
    await renderAsAdministrator();
    expect(toast.error).toHaveBeenCalledWith(
      CATALOG_TITLE,
      expect.objectContaining({ description: "mod/main.js (syntax: Unexpected token)" })
    );
  });

  it("falls back to the local text when the catalog does not have the message", async () => {
    mockGetLabel.mockImplementation((key: string) => key);
    await renderAsAdministrator();
    expect(toast.error).toHaveBeenCalledWith(FALLBACK_KEY, expect.anything());
  });

  it("does not tell other roles", async () => {
    mockedFailures.mockReturnValue([FAILURE]);
    withSession({ token: "token", passwordExpired: false, currentRole: { userLevel: "  O" } });
    render(<UiExtensionsPreloader />);
    await waitFor(() => expect(mockedLoad).toHaveBeenCalled());
    await Promise.resolve();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("isUiExtensionsAdmin", () => {
  it("accepts system and client administrator levels", () => {
    expect(isUiExtensionsAdmin("S")).toBe(true);
    expect(isUiExtensionsAdmin(" CO")).toBe(true);
    expect(isUiExtensionsAdmin("  O")).toBe(false);
    expect(isUiExtensionsAdmin(undefined)).toBe(false);
  });
});
