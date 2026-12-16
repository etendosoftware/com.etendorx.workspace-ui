import { act, fireEvent, render, waitFor } from "@testing-library/react";
import ProcessDefinitionModal from "../ProcessDefinitionModal";
import type React from "react";
// Keep imports for things used in the test body
import { mockExecuteStringFunctionResponse, mockFetchResponseOk, clickExecuteButton, mockFormData } from "../testUtils";
import { BUSINESS_PARTNER_TAB_ID, currencyMessage, RECORD_A } from "@/utils/testUtils/serverMessages";
import { getMessageBarState, messageBar } from "@/utils/processes/definition/messageBarStore";
import { buildDelegatingBody } from "@/utils/processes/definition/classicFunctionNames";
import { CLASSIC_VALIDATION_FAILED, HOOK_CONVENTION } from "@/utils/processes/definition/hookConventions";
import { DIRECT_EXECUTE_BODY } from "@/utils/processes/definition/manualHandler";
import { resetUiExtensions } from "@/utils/processes/definition/uiExtensions";

// Module extension scripts served by the ERP: none unless a test says otherwise.
const mockFetchUiExtensions = jest.fn().mockResolvedValue([]);
jest.mock("@workspaceui/api-client/src/api/uiExtensions", () => ({
  fetchUiExtensions: (...args: unknown[]) => mockFetchUiExtensions(...args),
}));

// Mock executeStringFunction
const mockExecuteStringFunction = jest.fn().mockResolvedValue(mockExecuteStringFunctionResponse);

jest.mock("@/utils/functions", () => ({
  executeStringFunction: (...args: unknown[]) => mockExecuteStringFunction(...args),
}));

// The record of a link always opens, after the callback of who shows the message
const mockOpenRecordLink = jest.fn((_target: unknown, onBeforeOpen?: () => void) => onBeforeOpen?.());
jest.mock("@/hooks/navigation/useOpenRecordLink", () => ({ useOpenRecordLink: () => mockOpenRecordLink }));

// Mock global fetch
global.fetch = jest.fn().mockResolvedValue(mockFetchResponseOk);

jest.mock("@workspaceui/api-client/src/api/metadata", () => require("../testUtils").mockMetadataImplementation);

// Mock server actions
jest.mock("@/app/actions/process", () => ({
  executeProcess: jest.fn(),
}));

jest.mock("@/app/actions/revalidate", () => ({
  revalidateDopoProcess: jest.fn().mockResolvedValue({ success: true }),
}));

// Mock user context
jest.mock("@/hooks/useUserContext", () => ({
  useUserContext: () => require("../testUtils").mockUserContextData,
}));

// Mock other hooks
jest.mock("@/contexts/tab", () => ({
  useTabContext: () => require("../testUtils").mockTabContextData,
}));

jest.mock("@/stores/windowStore", () => ({
  useWindowStore: (selector: (s: any) => any) =>
    selector({
      triggerRecovery: jest.fn(),
      isRecoveryLoading: false,
    }),
}));

jest.mock("@/hooks/useSelected", () => ({
  useSelected: () => require("../testUtils").mockSelectedData,
}));

jest.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// Configurable seed-loading flag so a test can simulate the async process-defaults
// seed being in-flight (true) vs complete (false). Defaults to false, preserving
// the behaviour every other test in this file relies on.
let mockInitializationLoading = false;
jest.mock("@/hooks/useProcessInitialization", () => ({
  useProcessInitialization: () => ({
    ...require("../testUtils").mockProcessInitializationData,
    loading: mockInitializationLoading,
  }),
}));

jest.mock("@/hooks/useProcessInitialState", () => ({
  useProcessInitializationState: () => require("../testUtils").mockProcessInitialStateData,
}));

jest.mock("@/hooks/datasource/useProcessDatasourceConfig", () => ({
  useProcessConfig: () => require("../testUtils").mockProcessConfigData,
}));

jest.mock("@/utils/processes/definition/constants", () => require("../testUtils").mockProcessDefinitionConstants);

// Mock Components
// File the parameter selector hands to the modal when its "pick-file" button is clicked.
let mockFileToPick: File | null = null;
jest.mock("@/components/ProcessModal/selectors/ProcessParameterSelector", () => ({
  __esModule: true,
  default: ({ parameter, onFileChange }: any) => {
    const { MockParamSelector } = require("../testUtils");
    return (
      <>
        <MockParamSelector />
        {mockFileToPick && (
          <button type="button" onClick={() => onFileChange(parameter.dBColumnName, mockFileToPick)}>
            pick-file
          </button>
        )}
      </>
    );
  },
}));

jest.mock("@/components/ProcessModal/WindowReferenceGrid", () => ({
  __esModule: true,
  default: () => {
    const { MockWindowGrid } = require("../testUtils");
    return <MockWindowGrid />;
  },
}));

jest.mock("@/components/Modal", () => ({
  __esModule: true,
  default: ({ children }: any) => {
    const { MockModal } = require("../testUtils");
    return <MockModal>{children}</MockModal>;
  },
}));

jest.mock("@/components/loading", () => ({
  __esModule: true,
  default: () => {
    const { MockLoading } = require("../testUtils");
    return <MockLoading />;
  },
}));

jest.mock("@workspaceui/componentlibrary/src/components/Button/Button", () => ({
  __esModule: true,
  default: (props: any) => {
    const { MockButton } = require("../testUtils");
    return <MockButton {...props} />;
  },
}));

jest.mock("react-hook-form", () => ({
  FormProvider: ({ children }: { children: React.ReactNode }) => children,
  useForm: () => require("../testUtils").mockFormData,
  useFormState: () => require("../testUtils").mockFormState,
}));

// Functions a module script registers under the Classic names of the dictionary.
const ON_PROCESS_NAME = "OB.ACME.onProcess";
const ON_LOAD_NAME = "OB.ACME.onLoad";
const MANUAL_HANDLER_NAME = "OB.ACME.send";
const REGISTERING_CODE = "OB.ACME = { onProcess: () => undefined, onLoad: () => undefined, send: () => undefined };";
const acmeModules = [
  {
    javaPackage: "com.acme",
    version: "1.0.0",
    apiVersion: 1,
    files: [{ path: "acme.js", code: REGISTERING_CODE }],
  },
];

/** Serves the module that registers the hooks above, for the tests of the enclosing describe. */
const useModuleScripts = () => {
  beforeEach(() => {
    resetUiExtensions();
    mockFetchUiExtensions.mockResolvedValue(acmeModules);
  });

  afterEach(() => {
    mockFetchUiExtensions.mockResolvedValue([]);
    resetUiExtensions();
  });
};

describe("ProcessDefinitionModal Execution Flows", () => {
  const mockClose = jest.fn();
  const mockSuccess = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderModal = (button: any) => {
    return render(<ProcessDefinitionModal button={button} open={true} onClose={mockClose} onSuccess={mockSuccess} />);
  };

  test("Direct Java Process Execution (no onProcess, javaClassName present)", async () => {
    const directJavaButton = {
      name: "Java Process",
      processDefinition: {
        id: "TEST_PROCESS_ID",
        name: "Test Java Process",
        javaClassName: "com.test.TestProcess",
        parameters: {},
      },
    };

    const container = renderModal(directJavaButton);
    await clickExecuteButton(container);

    await waitFor(() => {
      // Should call fetch directly
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/erp/org.openbravo.client.kernel"),
        expect.objectContaining({
          method: "POST",
          body: expect.stringMatching(/test-record/),
        })
      );
    });
  });

  test("Report Process Execution (Polling)", async () => {
    // Mock the initial POST to report-and-process
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ pInstanceId: "TEST_PINSTANCE_ID" }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ isProcessing: false, result: 1, errorMsg: "Success" }),
      } as Response); // Status check mock

    const reportButton = {
      name: "Report Process",
      processDefinition: {
        id: "TEST_REPORT_ID",
        name: "Test Report",
        parameters: {},
      },
      type: "report-and-process", // Important check type
    };

    // Need to pass type prop which comes from ProcessDefinitionModalProps
    const container = render(
      <ProcessDefinitionModal
        button={reportButton}
        open={true}
        onClose={mockClose}
        onSuccess={mockSuccess}
        type="report-and-process"
      />
    );

    // Use await with clickExecuteButton
    await clickExecuteButton(container);

    await waitFor(() => {
      // First call: execute
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/process/report-and-process",
        expect.objectContaining({
          method: "POST",
        })
      );
    });

    await waitFor(() => {
      // Second call: poll status
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/process/report-and-process/TEST_PINSTANCE_ID"),
        expect.anything()
      );
    });
  });

  // Classic's openProcess returns before buildProcess when uiPattern is 'M', so a
  // Manual process never gets a parameter window. Its OBUIAPP_Parameter rows are
  // dead metadata (e.g. the SII senders' "Warning" row, whose default value is the
  // confirmation text the migrated script raises through confirm()).
  describe("Manual process parameters", () => {
    const warningParameter = {
      name: "Warning",
      dBColumnName: "warning",
      reference: "14",
      defaultValue: "This action is not reversible",
    };

    const manualButton = (uIPattern?: string) => ({
      name: "Send to SII",
      processDefinition: {
        id: "TEST_MANUAL_ID",
        name: "SII Invoice Sender",
        javaClassName: "OB.AEATSII.send",
        uIPattern,
        parameters: { warning: warningParameter },
      },
    });

    test("does not render the dictionary parameters of a Manual process", () => {
      const { queryAllByTestId } = renderModal(manualButton("M"));
      expect(queryAllByTestId("param-selector")).toHaveLength(0);
    });

    test("still renders the same parameters for a non-Manual process", () => {
      const { queryAllByTestId } = renderModal(manualButton());
      expect(queryAllByTestId("param-selector")).toHaveLength(1);
    });
  });

  describe("onLoad seed timing", () => {
    useModuleScripts();

    const onLoadButton = {
      name: "OnLoad Process",
      processDefinition: {
        id: "TEST_ONLOAD_ID",
        name: "Test OnLoad",
        parameters: {},
        loadFunction: ON_LOAD_NAME,
      },
    };

    afterEach(() => {
      // Restore the default so the rest of the file is unaffected.
      mockInitializationLoading = false;
    });

    test("does NOT run onLoad while the process-defaults seed is in-flight", async () => {
      mockInitializationLoading = true;
      renderModal(onLoadButton);

      // Flush pending microtasks; onLoad must stay deferred (Classic seeds first).
      await Promise.resolve();
      await Promise.resolve();
      expect(mockExecuteStringFunction).not.toHaveBeenCalled();
    });

    test("runs onLoad once the seed completes and clears seed-time validation errors", async () => {
      // onLoad returns nothing so the loop does not early-return before clearErrors.
      mockExecuteStringFunction.mockResolvedValueOnce(undefined);
      mockInitializationLoading = false;
      renderModal(onLoadButton);

      await waitFor(() => {
        expect(mockExecuteStringFunction).toHaveBeenCalledWith(
          buildDelegatingBody("onLoad", ON_LOAD_NAME, HOOK_CONVENTION.CLASSIC),
          expect.anything(),
          expect.anything(),
          expect.anything()
        );
      });
      await waitFor(() => {
        expect(mockFormData.clearErrors).toHaveBeenCalled();
      });
    });
  });

  // An openUrl hand-off produces no result, so in direct-execute mode the bare
  // overlay would stay up forever. When the popup is blocked, the "Open link"
  // banner is the only remaining way to reach the URL and must be visible.
  describe("direct-execute overlay and the message bar", () => {
    useModuleScripts();

    const openUrlButton = {
      name: "Open Swagger",
      processDefinition: {
        id: "TEST_OPENURL_ID",
        name: "Open Swagger",
        parameters: {},
        loadFunction: ON_LOAD_NAME,
        clientSideValidation: ON_PROCESS_NAME,
      },
    };

    const originalOpen = window.open;

    afterEach(() => {
      window.open = originalOpen;
      messageBar.hide();
    });

    test("closes on the script's request even though the execution transition is still pending", async () => {
      const openedWindow = {} as Window;
      window.open = jest.fn(() => openedWindow) as unknown as typeof window.open;
      mockExecuteStringFunction
        .mockResolvedValueOnce({ type: "directExecute" })
        .mockResolvedValueOnce({ type: "openUrl", url: "https://example.test", closeModal: true });

      renderModal(openUrlButton);

      // `closeModal` dispatches from inside the transition, so a close routed
      // through the user-facing pending guard would never fire and the overlay
      // would hang forever with no chrome to dismiss it.
      await waitFor(() => expect(mockClose).toHaveBeenCalled());
    });

    test("gives the chrome back so the popup-blocked banner is reachable", async () => {
      window.open = jest.fn(() => null) as unknown as typeof window.open;
      mockExecuteStringFunction
        .mockResolvedValueOnce({ type: "directExecute" })
        .mockResolvedValueOnce({ type: "openUrl", url: "https://example.test" });

      const { findByTestId, findByText } = renderModal(openUrlButton);

      // The message bar only exists in the chrome, never in the bare overlay.
      expect(await findByTestId("ProcessMessageBar__container")).toBeInTheDocument();
      expect(await findByText("process.popupBlocked")).toBeInTheDocument();
      expect(await findByText("process.openLink")).toBeInTheDocument();
    });

    // The failure this whole change is about: the handler answered with a business
    // error, the script never inspected it, so the URL came back undefined. The
    // hand-off cannot be served — and reporting success would be a lie.
    test("reports an error instead of success when the hand-off carries no url", async () => {
      window.open = jest.fn(() => null) as unknown as typeof window.open;
      mockExecuteStringFunction
        .mockResolvedValueOnce({ type: "directExecute" })
        .mockResolvedValueOnce({ type: "openUrl", url: undefined, closeModal: true });

      const { findByText } = renderModal(openUrlButton);

      expect(await findByText("process.openUrlMissingUrl")).toBeInTheDocument();
      // The success path closes the modal; this one must leave it open and readable.
      expect(mockClose).not.toHaveBeenCalled();
    });
  });

  // Classic headed the message bar with the handler's own title
  // (`setMessage(TYPE_ERROR, data.message.title, data.message.text)`), so the
  // in-modal banner must use it whenever the response carries one.
  describe("error banner heading", () => {
    useModuleScripts();

    const errorButton = {
      name: "Recalculate Permissions",
      processDefinition: {
        id: "TEST_BANNER_ID",
        name: "Recalculate Role Permissions",
        parameters: {},
        clientSideValidation: ON_PROCESS_NAME,
      },
    };

    test("uses the server title when the response carries one", async () => {
      mockExecuteStringFunction.mockResolvedValueOnce({
        message: { msgType: "error", msgTitle: "Recalculation failed", msgText: "Inconsistent inheritance" },
      });

      const container = renderModal(errorButton);
      await clickExecuteButton(container);

      expect(await container.findByText("Recalculation failed")).toBeInTheDocument();
      expect(await container.findByText("Inconsistent inheritance")).toBeInTheDocument();
    });

    // A migrated script that hands the handler's own `message` back untouched —
    // the raw Etendo spelling, not the script-facing msgType/msgTitle/msgText.
    // This is how PSD2 Get Consents surfaces "No API Key available for the user."
    test("renders the handler's raw message shape as an error, title included", async () => {
      mockExecuteStringFunction.mockResolvedValueOnce({
        message: { severity: "error", title: "ERROR", text: "No API Key available for the user." },
      });

      const container = renderModal(errorButton);
      await clickExecuteButton(container);

      expect(await container.findByText("ERROR")).toBeInTheDocument();
      expect(await container.findByText("No API Key available for the user.")).toBeInTheDocument();
      // An error keeps the dialog open so the message stays readable.
      expect(mockClose).not.toHaveBeenCalled();
    });

    test("falls back to the generic heading when the response carries no title", async () => {
      mockExecuteStringFunction.mockResolvedValueOnce({
        message: { msgType: "error", msgText: "Inconsistent inheritance" },
      });

      const container = renderModal(errorButton);
      await clickExecuteButton(container);

      expect(await container.findByText("process.processError")).toBeInTheDocument();
    });

    test("shows no result when a Classic onProcess failed its own validation", async () => {
      mockExecuteStringFunction.mockResolvedValueOnce(CLASSIC_VALIDATION_FAILED);

      const container = renderModal(errorButton);
      await clickExecuteButton(container);

      await waitFor(() => expect(mockExecuteStringFunction).toHaveBeenCalled());
      expect(container.queryByText("process.processError")).not.toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalledWith(
        expect.stringContaining("/api/erp/org.openbravo.client.kernel"),
        expect.anything()
      );
    });

    test("opens the record of a link of the message and closes the dialog", async () => {
      mockExecuteStringFunction.mockResolvedValueOnce({
        message: { msgType: "error", msgText: currencyMessage(RECORD_A, "Partner A") },
      });

      const container = renderModal(errorButton);
      await clickExecuteButton(container);
      const link = await container.findByRole("button", { name: "Partner A" });
      expect(mockClose).not.toHaveBeenCalled();
      fireEvent.click(link);

      expect(mockOpenRecordLink).toHaveBeenCalledWith(
        expect.objectContaining({ tabId: BUSINESS_PARTNER_TAB_ID, recordId: RECORD_A }),
        expect.any(Function)
      );
      expect(mockClose).toHaveBeenCalledTimes(1);
      expect(container.queryByText("packing.checkStatus")).not.toBeInTheDocument();
    });
  });

  // Classic's OBProcessFileUpload rejects a file above OBUIAPP_ProcessFileUploadMaxSize (10 MB when the
  // preference is not set) on click: the message shows and nothing is sent.
  describe("file upload maximum size", () => {
    const MEGABYTE = 1024 * 1024;
    const certificateButton = {
      name: "Añadir Certificado Digital",
      processDefinition: {
        id: "TEST_CERTIFICATE_ID",
        name: "Add Certificate",
        javaClassName: "com.test.AddCertificate",
        parameters: { certificate: { name: "Certificado", dBColumnName: "etsg_certificate_file", reference: "14" } },
      },
    };

    const makeFile = (size: number) => {
      const file = new File([], "certificate.p12");
      Object.defineProperty(file, "size", { value: size });
      return file;
    };

    const executeWithFile = async (size: number) => {
      mockFileToPick = makeFile(size);
      const container = renderModal(certificateButton);
      fireEvent.click(container.getByText("pick-file"));
      await clickExecuteButton(container);
      return container;
    };

    const pickAnotherFile = (container: ReturnType<typeof renderModal>) => {
      mockFileToPick = makeFile(MEGABYTE);
      fireEvent.click(container.getByText("pick-file"));
    };

    afterEach(() => {
      mockFileToPick = null;
    });

    test("shows the maximum size message and sends nothing for a larger file", async () => {
      const setMessage = jest.spyOn(messageBar, "setMessage");

      await executeWithFile(15 * MEGABYTE);

      expect(setMessage).toHaveBeenCalledWith("error", null, "OBUIAPP_ProcessFileMaxSizeExceeded");
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test("keeps the maximum size message when another file is chosen, as Classic", async () => {
      const container = await executeWithFile(15 * MEGABYTE);

      pickAnotherFile(container);

      expect(getMessageBarState()?.html).toBe("OBUIAPP_ProcessFileMaxSizeExceeded");
    });

    test("hides the maximum size message and runs the process when executed with a file that fits", async () => {
      const container = await executeWithFile(15 * MEGABYTE);

      pickAnotherFile(container);
      await clickExecuteButton(container);

      expect(getMessageBarState()?.html).not.toBe("OBUIAPP_ProcessFileMaxSizeExceeded");
      await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    });

    test("keeps a message shown after the maximum size message when executing again", async () => {
      const container = await executeWithFile(15 * MEGABYTE);
      act(() => messageBar.setMessage("info", null, "Shown by the process"));
      const hide = jest.spyOn(messageBar, "hide");

      pickAnotherFile(container);
      await clickExecuteButton(container);

      expect(hide).not.toHaveBeenCalled();
    });

    test("uploads a file within the limit", async () => {
      await executeWithFile(MEGABYTE);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          expect.stringContaining("/api/erp/org.openbravo.client.kernel"),
          expect.objectContaining({ body: expect.any(FormData) })
        );
      });
    });
  });

  // Hooks bound to the functions module scripts register under the Classic names of the dictionary.
  describe("hooks bound to module scripts", () => {
    const namedButton = (processDefinition: Record<string, unknown>) => ({
      name: "Named Process",
      processDefinition: {
        id: "TEST_NAMED_ID",
        name: "Named Process",
        javaClassName: "com.test.TestProcess",
        parameters: {},
        ...processDefinition,
      },
    });

    const calledWithCode = (code: string) =>
      mockExecuteStringFunction.mock.calls.some(([calledCode]) => calledCode === code);

    useModuleScripts();

    test("runs the onProcess a module registered under the Classic name instead of the Java handler", async () => {
      const container = renderModal(namedButton({ clientSideValidation: ON_PROCESS_NAME }));
      await clickExecuteButton(container);

      await waitFor(() =>
        expect(calledWithCode(buildDelegatingBody("onProcess", ON_PROCESS_NAME, HOOK_CONVENTION.CLASSIC))).toBe(true)
      );
    });

    test("runs it as the Pick & Execute pre-submit validation too", async () => {
      const container = renderModal(
        namedButton({ clientSideValidation: ON_PROCESS_NAME, uIPattern: "OBUIAPP_PickAndExecute" })
      );
      await clickExecuteButton(container);

      await waitFor(() =>
        expect(calledWithCode(buildDelegatingBody("onProcess", ON_PROCESS_NAME, HOOK_CONVENTION.CLASSIC))).toBe(true)
      );
    });

    test("keeps the script's own message when a Classic Pick & Execute onProcess fails its validation", async () => {
      const scriptMessage = "Select at least one line";
      mockExecuteStringFunction.mockImplementationOnce(async () => {
        messageBar.setMessage("error", null, scriptMessage);
        return CLASSIC_VALIDATION_FAILED;
      });
      const container = renderModal(
        namedButton({ clientSideValidation: ON_PROCESS_NAME, uIPattern: "OBUIAPP_PickAndExecute" })
      );
      await clickExecuteButton(container);

      await waitFor(() => expect(mockExecuteStringFunction).toHaveBeenCalled());
      expect(getMessageBarState()?.html).toBe(scriptMessage);
      expect(global.fetch).not.toHaveBeenCalledWith(
        expect.stringContaining("/api/erp/org.openbravo.client.kernel"),
        expect.anything()
      );
    });

    test("keeps the Java handler when no module implements the name", async () => {
      mockFetchUiExtensions.mockResolvedValue([]);
      const container = renderModal(namedButton({ clientSideValidation: ON_PROCESS_NAME }));
      await clickExecuteButton(container);

      await waitFor(() =>
        expect(global.fetch).toHaveBeenCalledWith(
          expect.stringContaining("/api/erp/org.openbravo.client.kernel"),
          expect.objectContaining({ method: "POST" })
        )
      );
      expect(mockExecuteStringFunction).not.toHaveBeenCalled();
    });

    test("waits for the module scripts before running the onLoad", async () => {
      let deliver: (modules: unknown) => void = () => undefined;
      mockFetchUiExtensions.mockReturnValue(
        new Promise((resolve) => {
          deliver = resolve;
        })
      );
      mockExecuteStringFunction.mockResolvedValueOnce(undefined);
      renderModal(namedButton({ loadFunction: ON_LOAD_NAME }));

      await Promise.resolve();
      await Promise.resolve();
      expect(mockExecuteStringFunction).not.toHaveBeenCalled();

      await act(async () => {
        deliver(acmeModules);
      });
      await waitFor(() =>
        expect(calledWithCode(buildDelegatingBody("onLoad", ON_LOAD_NAME, HOOK_CONVENTION.CLASSIC))).toBe(true)
      );
    });

    test("executes a Manual process directly with the handler a module defines under its Classic name", async () => {
      mockExecuteStringFunction.mockResolvedValueOnce({ type: "directExecute" });
      renderModal(namedButton({ uIPattern: "M", javaClassName: MANUAL_HANDLER_NAME }));

      await waitFor(() => expect(calledWithCode(DIRECT_EXECUTE_BODY)).toBe(true));
      await waitFor(() =>
        expect(calledWithCode(buildDelegatingBody("onProcess", MANUAL_HANDLER_NAME, HOOK_CONVENTION.MANUAL))).toBe(true)
      );
    });

    test("does not bind the hooks of a Manual process whose handler no module defines", async () => {
      const container = renderModal(
        namedButton({ uIPattern: "M", javaClassName: "OB.ACME.unknown", loadFunction: ON_LOAD_NAME })
      );
      await clickExecuteButton(container);

      await Promise.resolve();
      expect(calledWithCode(buildDelegatingBody("onLoad", ON_LOAD_NAME, HOOK_CONVENTION.CLASSIC))).toBe(false);
    });
  });
});
