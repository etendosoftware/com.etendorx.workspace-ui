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

import type { ReactElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import MessageBanner from "@/components/MessageBanner";
import ProcessMessageBar from "@/components/ProcessModal/ProcessMessageBar";
import ServerMessage from "@/components/ServerMessage";
import { ToastContent } from "@/components/ToastContent";
import { useStatusModal } from "@/hooks/Toolbar/useStatusModal";
import { showCalloutMessages } from "@/utils/callouts/calloutMessages";
import { messageBar } from "@/utils/processes/definition/messageBarStore";
import { BUSINESS_PARTNER_TAB_ID, currencyMessage, RECORD_A, RECORD_B } from "@/utils/testUtils/serverMessages";

const mockOpenRecordLink = jest.fn();

jest.mock("sonner", () => ({ toast: { error: jest.fn(), warning: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("@/hooks/navigation/useOpenRecordLink", () => ({ useOpenRecordLink: () => mockOpenRecordLink }));
jest.mock("@/utils/logger", () => ({ logger: { warn: jest.fn() } }));

const NAME_A = "Partner A";
const NAME_B = "Partner B";
const MESSAGE = `${currencyMessage(RECORD_A, NAME_A)}<br/>${currencyMessage(RECORD_B, NAME_B)}`;

const clickLink = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("ServerMessage", () => {
  beforeEach(() => jest.clearAllMocks());

  it("keeps the formatting of the message", () => {
    const { container } = render(
      <ServerMessage text={`<b class="strong">One</b><br/><ul><li>Two</li></ul><!-- note -->`} className="text-sm" />
    );

    expect((container.firstChild as Element).outerHTML).toContain(`<b class="strong">One</b><br><ul><li>Two</li></ul>`);
    expect(container.firstChild).toHaveClass("text-sm");
  });

  it("opens the record of each link", () => {
    const onOpenRecord = jest.fn();
    render(<ServerMessage text={MESSAGE} onOpenRecord={onOpenRecord} />);

    clickLink(NAME_B);
    clickLink(NAME_A);

    expect(mockOpenRecordLink.mock.calls).toEqual([
      [
        { tabId: BUSINESS_PARTNER_TAB_ID, recordId: RECORD_B, opensFullList: false, opensNewRecord: false },
        onOpenRecord,
      ],
      [
        { tabId: BUSINESS_PARTNER_TAB_ID, recordId: RECORD_A, opensFullList: false, opensNewRecord: false },
        onOpenRecord,
      ],
    ]);
  });

  it("opens the tab of a link without record", () => {
    render(<ServerMessage text={`<a onclick="OB.Utilities.openDirectTab('220')">Tab</a>`} />);

    clickLink("Tab");

    expect(mockOpenRecordLink).toHaveBeenCalledWith(
      { tabId: "220", recordId: undefined, opensFullList: false, opensNewRecord: false },
      undefined
    );
  });

  it("opens the record with the full list behind it when the link asks for it", () => {
    render(
      <ServerMessage
        text={`<a onclick="OB.Utilities.openDirectTab('220', 'R1', null, null, null, false)">Record</a>`}
      />
    );

    clickLink("Record");

    expect(mockOpenRecordLink).toHaveBeenCalledWith(
      { tabId: "220", recordId: "R1", opensFullList: true, opensNewRecord: false },
      undefined
    );
  });

  it("opens a new record and the grid with the filter of the link", () => {
    const criteria = `{criteria: [{fieldName: 'name', operator: 'iEquals', value: 'A &amp; B'}]}`;
    render(
      <ServerMessage
        text={`<a onclick="OB.Utilities.openDirectTab('220', null, 'NEW')">New</a>
          <a onclick="OB.Utilities.openDirectTab('220', null, null, null, ${criteria})">Filtered</a>`}
      />
    );

    clickLink("New");
    clickLink("Filtered");

    const [[newTarget], [filteredTarget]] = mockOpenRecordLink.mock.calls;
    expect(newTarget).toMatchObject({ tabId: "220", opensNewRecord: true, criteria: undefined });
    expect(filteredTarget).toMatchObject({ opensNewRecord: false, criteria: criteria.replace("&amp;", "&") });
  });

  it.each([
    ["a script address", `<a href="javascript:OB.Utilities.openDirectTab('220', '${RECORD_A}')">${NAME_A}</a>`],
    ["the onclick of another tag", `<span onclick="OB.Utilities.openDirectTab('220', '${RECORD_A}')">${NAME_A}</span>`],
  ])("opens the record written in %s", (_case, text) => {
    render(<ServerMessage text={text} />);

    clickLink(NAME_A);

    expect(mockOpenRecordLink).toHaveBeenCalledWith(
      { tabId: "220", recordId: RECORD_A, opensFullList: false, opensNewRecord: false },
      undefined
    );
  });

  it("opens an external link in a new tab of the browser", () => {
    render(<ServerMessage text={`<a href="https://docs.etendo.software/">Docs</a>`} />);

    const link = screen.getByRole("link", { name: "Docs" });
    expect(link).toHaveAttribute("href", "https://docs.etendo.software/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("shows only the text of a link with an unknown script", () => {
    render(<ServerMessage text={`<a href="#" onclick="window.x.undo()">cancel</a>`} />);

    expect(screen.getByText("cancel")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("links of server messages in every place", () => {
  const expectLinksToOpen = () => {
    clickLink(NAME_A);
    clickLink(NAME_B);
    expect(mockOpenRecordLink.mock.calls.map(([target]) => target.recordId)).toEqual([RECORD_A, RECORD_B]);
  };

  /** Shows a toast through `useStatusModal` and renders the node given to sonner. */
  const renderStatusToast = (show: (modal: ReturnType<typeof useStatusModal>) => void) => {
    const Probe = () => {
      show(useStatusModal());
      return null;
    };
    const { unmount } = render(<Probe />);
    unmount();
    const [node, options] = (toast.error as jest.Mock).mock.calls[0];
    render(node as ReactElement);
    return options;
  };

  beforeEach(() => jest.clearAllMocks());

  it("process result", () => {
    render(<ToastContent message={MESSAGE} />);
    expectLinksToOpen();
  });

  it("message banner", () => {
    render(
      <MessageBanner severity="error" html={MESSAGE} actions={[]} onClose={jest.fn()} closeLabel="x" testIdPrefix="T" />
    );
    expectLinksToOpen();
  });

  it("message bar of a process", () => {
    const onOpenRecord = jest.fn();
    render(<ProcessMessageBar onOpenRecord={onOpenRecord} />);
    act(() => messageBar.setMessage("error", null, MESSAGE));

    expectLinksToOpen();
    expect(mockOpenRecordLink).toHaveBeenCalledWith(expect.anything(), onOpenRecord);
    act(() => messageBar.hide());
  });

  it("save and delete notices, which wait for the user", () => {
    const options = renderStatusToast((modal) => modal.showErrorModal(MESSAGE));

    expect(options.duration).toBe(Number.POSITIVE_INFINITY);
    expectLinksToOpen();
  });

  it("callout messages, which wait for the user", () => {
    const options = renderStatusToast((modal) =>
      showCalloutMessages([{ text: MESSAGE, severity: "TYPE_ERROR" }], modal.showStatusModal)
    );

    expect(options.duration).toBe(Number.POSITIVE_INFINITY);
    expectLinksToOpen();
  });
});
