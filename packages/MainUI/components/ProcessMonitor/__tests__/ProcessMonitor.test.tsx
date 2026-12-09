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

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import type {
  ProcessExecution,
  ProcessExecutionDetail as Detail,
} from "@workspaceui/api-client/src/api/processMonitor";
import { fetchProcessMonitorDetail } from "@workspaceui/api-client/src/api/processMonitor";
import ProcessMonitorButton from "../ProcessMonitorButton";
import ProcessExecutionDetail from "../ProcessExecutionDetail";
import { useProcessMonitorStore } from "@/stores/processMonitorStore";
import { notifyTransitions } from "@/utils/processMonitor/notifyTransitions";
import { PROCESS_MONITOR_WINDOW_ID, PROCESS_REQUEST_WINDOW_ID } from "@/utils/processMonitor/constants";

// The global manual mock renders IconButton as a plain <div>; the real button is needed here.
jest.mock("@workspaceui/componentlibrary/src/components/IconButton", () =>
  jest.requireActual("@workspaceui/componentlibrary/src/components/IconButton")
);
// The real Menu stays hidden until it measures its position.
jest.mock("@workspaceui/componentlibrary/src/components/Menu", () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
jest.mock("@workspaceui/componentlibrary/src/components/BasicModal", () => ({
  __esModule: true,
  default: ({ tittleHeader, children }: { tittleHeader?: string; children: React.ReactNode }) => (
    <dialog open aria-label={tittleHeader}>
      {children}
    </dialog>
  ),
}));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
const mockUseProcessMonitorPolling = jest.fn();
jest.mock("@/hooks/useProcessMonitorPolling", () => ({
  useProcessMonitorPolling: (...args: unknown[]) => mockUseProcessMonitorPolling(...args),
}));
jest.mock("@workspaceui/api-client/src/api/processMonitor", () => ({
  ...jest.requireActual("@workspaceui/api-client/src/api/processMonitor"),
  fetchProcessMonitorDetail: jest.fn(),
}));

// The menu of the role says whether it has a window of the monitor (ETC-59)
const mockGetMenu = jest.fn();
jest.mock("@workspaceui/api-client/src/api/metadata", () => ({
  Metadata: { getMenu: (...args: unknown[]) => mockGetMenu(...args) },
}));
const MONITOR_MENU = [
  {
    id: "m1",
    name: "Process Scheduling",
    children: [{ id: "m2", name: "Process Monitor", windowId: "EF3E837705944F4DBF398D683D36ACE0" }],
  },
];

const mockSetWindowActive = jest.fn();
const mockLoadWindowData = jest.fn().mockResolvedValue(undefined);
jest.mock("@/stores/userStore", () => ({
  useUserStore: (selector: (s: unknown) => unknown) =>
    selector({ token: "jwt", currentRole: { id: "r1" }, passwordExpired: false }),
}));
jest.mock("@/stores/windowStore", () => ({
  useWindowStore: Object.assign(
    (selector: (s: unknown) => unknown) => selector({ setWindowActive: mockSetWindowActive }),
    { getState: () => ({ windows: {}, dirtyWindows: {}, setWindowActive: mockSetWindowActive }) }
  ),
}));
// Opening a window also requests its saved views: not what these tests check
jest.mock("@/utils/savedViews/defaultViews", () => ({ prefetchWindowViewSettings: jest.fn() }));
jest.mock("@/stores/metadataStore", () => ({
  useMetadataZustandStore: (selector: (s: unknown) => unknown) => selector({ loadWindowData: mockLoadWindowData }),
}));

const mockFetchDetail = fetchProcessMonitorDetail as jest.Mock;

const build = (id: string, status: ProcessExecution["status"], updatedMs: number): ProcessExecution => ({
  id,
  processRequestId: null,
  processId: null,
  processName: `Process ${id}`,
  background: true,
  status,
  statusCode: "X",
  finished: status !== "RUNNING",
  startTime: null,
  endTime: null,
  durationMs: null,
  duration: null,
  updated: null,
  updatedMs,
});

const detailOf = (id: string, extra: Partial<Detail> = {}): Detail => ({
  ...build(id, "FAILED", 1),
  log: null,
  errorMessage: null,
  report: null,
  ...extra,
});

/** Renders the button once the menu of the role told it has the monitor. */
const renderButton = async () => {
  const rendered = render(<ProcessMonitorButton />);
  await screen.findByTestId("IconButton__process-monitor");
  return rendered;
};

/** Failed and misfired start collapsed: opens one by clicking its header. */
const expandSection = (testId: string) =>
  fireEvent.click(within(screen.getByTestId(testId)).getByRole("button", { expanded: false }));

describe("ProcessMonitorButton", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetMenu.mockResolvedValue(MONITOR_MENU);
    useProcessMonitorStore.getState().reset();
  });

  it("uses the running label, not a badge on the icon, when something is running", async () => {
    useProcessMonitorStore.setState({ runningCount: 3 });
    await renderButton();
    expect(screen.queryByTestId("process-monitor-running-badge")).toBeNull();
    expect(screen.getByLabelText("processMonitor.buttonLabelRunning")).toBeInTheDocument();
  });

  it("renders nothing when the role has no access", async () => {
    useProcessMonitorStore.setState({ forbidden: true });
    const { container } = render(<ProcessMonitorButton />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing and does not poll when the menu of the role has no window of the monitor", async () => {
    mockGetMenu.mockResolvedValue([
      { id: "m1", name: "Sales", children: [{ id: "m2", name: "Sales Order", windowId: "143" }] },
    ]);
    const { container } = render(<ProcessMonitorButton />);

    await waitFor(() => expect(mockGetMenu).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(mockUseProcessMonitorPolling).toHaveBeenLastCalledWith(false, "r1");
  });

  it("starts polling once the menu of the role has the monitor", async () => {
    await renderButton();
    expect(mockUseProcessMonitorPolling).toHaveBeenLastCalledWith(true, "r1");
  });

  it("lets the server decide when the menu cannot be read", async () => {
    mockGetMenu.mockRejectedValue(new Error("no menu"));
    await renderButton();
    expect(mockUseProcessMonitorPolling).toHaveBeenLastCalledWith(true, "r1");
  });

  it("lists the recent failures in the popover and opens the error detail on click", async () => {
    mockFetchDetail.mockReturnValue(new Promise(() => {}));
    useProcessMonitorStore.setState({
      executions: { a: build("a", "FAILED", 2), b: build("b", "COMPLETED", 3) },
    });
    await renderButton();
    fireEvent.click(screen.getByTestId("IconButton__process-monitor"));

    expect(screen.queryByText("Process a")).toBeNull();
    expandSection("process-monitor-failed");
    expect(screen.getByText("Process a")).toBeInTheDocument();
    expect(screen.queryByText("Process b")).toBeNull();

    fireEvent.click(screen.getByText("Process a"));
    expect(useProcessMonitorStore.getState().detailId).toBe("a");
  });

  it("lists the misfired runs in their own section, apart from the failed ones", async () => {
    useProcessMonitorStore.setState({
      executions: {
        m: { ...build("m", "OTHER", 2), statusCode: "MIS" },
        k: { ...build("k", "OTHER", 3), statusCode: "KIL" },
        f: build("f", "FAILED", 1),
      },
    });
    await renderButton();
    fireEvent.click(screen.getByTestId("IconButton__process-monitor"));

    expandSection("process-monitor-misfired");
    expandSection("process-monitor-failed");
    const misfired = screen.getByTestId("process-monitor-misfired");
    expect(misfired).toHaveTextContent("Process m");
    expect(misfired).not.toHaveTextContent("Process f");
    expect(screen.getByTestId("process-monitor-failed")).toHaveTextContent("Process f");
    expect(screen.getByTestId("process-monitor-failed")).not.toHaveTextContent("Process m");
    expect(screen.queryByText(/Process k/)).toBeNull();
  });

  it("hides the misfired section when none misfired", async () => {
    await renderButton();
    fireEvent.click(screen.getByTestId("IconButton__process-monitor"));
    expect(screen.queryByTestId("process-monitor-misfired")).toBeNull();
  });

  it("lists the running executions in their own section and opens the detail on click", async () => {
    mockFetchDetail.mockReturnValue(new Promise(() => {}));
    useProcessMonitorStore.setState({
      executions: { r: build("r", "RUNNING", 2), a: build("a", "FAILED", 1) },
    });
    await renderButton();
    fireEvent.click(screen.getByTestId("IconButton__process-monitor"));

    const section = screen.getByTestId("process-monitor-running");
    expect(within(section).getByRole("button", { expanded: true })).toBeInTheDocument();
    expect(section).toHaveTextContent("Process r");
    expect(section).not.toHaveTextContent("Process a");

    fireEvent.click(screen.getByText("Process r"));
    expect(useProcessMonitorStore.getState().detailId).toBe("r");
  });

  it("hides the running section when nothing is running", async () => {
    await renderButton();
    fireEvent.click(screen.getByTestId("IconButton__process-monitor"));
    expect(screen.queryByTestId("process-monitor-running")).toBeNull();
  });

  it("shows the empty state and the stale warning", async () => {
    useProcessMonitorStore.setState({ hasError: true });
    await renderButton();
    fireEvent.click(screen.getByTestId("IconButton__process-monitor"));

    expandSection("process-monitor-failed");
    expect(screen.getByText("processMonitor.noFailures")).toBeInTheDocument();
    expect(screen.getByText("processMonitor.staleWarning")).toBeInTheDocument();
  });

  it.each([
    ["processMonitor.requestWindow", PROCESS_REQUEST_WINDOW_ID],
    ["processMonitor.monitorWindow", PROCESS_MONITOR_WINDOW_ID],
  ])("opens the window behind the %s link", async (label, windowId) => {
    await renderButton();
    fireEvent.click(screen.getByTestId("IconButton__process-monitor"));
    fireEvent.click(screen.getByRole("button", { name: label }));

    expect(mockLoadWindowData).toHaveBeenCalledWith(windowId);
    expect(mockSetWindowActive).toHaveBeenCalledWith({
      windowIdentifier: expect.stringMatching(new RegExp(`^${windowId}_\\d+$`)),
      windowData: { title: label, initialized: true },
    });
  });
});

describe("ProcessExecutionDetail", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useProcessMonitorStore.getState().reset();
  });

  it("renders nothing without a selected execution", async () => {
    const { container } = render(<ProcessExecutionDetail />);
    expect(container).toBeEmptyDOMElement();
    expect(mockFetchDetail).not.toHaveBeenCalled();
  });

  it("shows the loading state, then the full error message", async () => {
    let resolve: (value: Detail) => void = () => {};
    mockFetchDetail.mockReturnValue(
      new Promise<Detail>((r) => {
        resolve = r;
      })
    );
    useProcessMonitorStore.setState({ detailId: "a", executions: { a: build("a", "FAILED", 1) } });
    render(<ProcessExecutionDetail />);

    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    await act(async () => resolve(detailOf("a", { errorMessage: "boom\nstack" })));

    expect(screen.getByTestId("process-monitor-error-message").textContent).toBe("boom\nstack");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("falls back to the log when there is no error message", async () => {
    mockFetchDetail.mockResolvedValue(detailOf("a", { log: "some log" }));
    useProcessMonitorStore.setState({ detailId: "a" });
    render(<ProcessExecutionDetail />);

    expect(await screen.findByText("some log")).toBeInTheDocument();
  });

  it("shows an error when the detail cannot be loaded", async () => {
    mockFetchDetail.mockRejectedValue(new Error("nope"));
    useProcessMonitorStore.setState({ detailId: "a" });
    render(<ProcessExecutionDetail />);

    expect(await screen.findByRole("alert")).toHaveTextContent("processMonitor.detailError");
  });

  it("does not flash the previous execution while the next one loads", async () => {
    mockFetchDetail.mockResolvedValueOnce(detailOf("a", { errorMessage: "error A" }));
    mockFetchDetail.mockReturnValueOnce(new Promise(() => {}));
    useProcessMonitorStore.setState({ detailId: "a" });
    render(<ProcessExecutionDetail />);
    await screen.findByText("error A");

    act(() => useProcessMonitorStore.getState().openDetail("b"));

    await waitFor(() => expect(screen.queryByText("error A")).toBeNull());
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });
});

describe("notifyTransitions", () => {
  it("toasts the failure with an action that opens the detail", async () => {
    const openDetail = jest.fn();
    notifyTransitions([{ execution: build("a", "FAILED", 1), status: "FAILED" }], {
      t: (key: string) => (key === "processMonitor.toast.failed" ? 'Process "%0" failed' : key),
      openDetail,
    });

    const [message, options] = (toast.error as jest.Mock).mock.calls[0];
    expect(message).toBe('Process "Process a" failed');
    options.action.onClick();
    expect(openDetail).toHaveBeenCalledWith("a");
  });

  it("does not interpret $ patterns in the process name", async () => {
    notifyTransitions([{ execution: { ...build("b", "FAILED", 1), processName: "A$&B" }, status: "FAILED" }], {
      t: (key: string) => (key === "processMonitor.toast.failed" ? "failed %0" : key),
      openDetail: jest.fn(),
    });

    expect((toast.error as jest.Mock).mock.calls.at(-1)[0]).toBe("failed A$&B");
  });
});
