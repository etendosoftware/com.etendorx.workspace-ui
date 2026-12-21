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

import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { BUSINESS_PARTNER_TAB_ID, RECORD_A } from "@/utils/testUtils/serverMessages";
import { openRecordLink, RECORD_LINK_RESULT, type RecordLinkResult } from "@/utils/window/openRecordLink";
import { RECORD_CANNOT_BE_OPENED_MESSAGE, useOpenRecordLink } from "../useOpenRecordLink";

const NOT_OPENED_TEXT = "The record could not be opened.";
const mockNotifyNoAccess = jest.fn();

jest.mock("sonner", () => ({ toast: { warning: jest.fn() } }));
jest.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock("@/contexts/language", () => ({
  useLanguage: () => ({
    getLabel: (code: string) => (code === "ETMETA_RecordCannotBeOpened" ? "The record could not be opened." : code),
  }),
}));
jest.mock("@/hooks/useEntryUnavailableNotice", () => ({ useEntryUnavailableNotice: () => mockNotifyNoAccess }));
jest.mock("@/utils/window/openRecordLink", () => ({
  ...jest.requireActual("@/utils/window/openRecordLink"),
  openRecordLink: jest.fn(),
}));

describe("useOpenRecordLink", () => {
  const target = { tabId: BUSINESS_PARTNER_TAB_ID, recordId: RECORD_A };
  const onBeforeOpen = jest.fn();

  const openWithResult = async (result: RecordLinkResult) => {
    (openRecordLink as jest.Mock).mockResolvedValue(result);
    const { result: hook } = renderHook(() => useOpenRecordLink());
    await act(() => hook.current(target, onBeforeOpen));
  };

  beforeEach(() => jest.clearAllMocks());

  it("shows no notice when the record opens", async () => {
    await openWithResult(RECORD_LINK_RESULT.OPENED);

    expect(openRecordLink).toHaveBeenCalledWith(target, onBeforeOpen);
    expect(mockNotifyNoAccess).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("tells the user the role has no access", async () => {
    await openWithResult(RECORD_LINK_RESULT.NO_ACCESS);

    expect(mockNotifyNoAccess).toHaveBeenCalledTimes(1);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("tells the user the record could not be opened with the text of the ERP", async () => {
    await openWithResult(RECORD_LINK_RESULT.NOT_FOUND);

    expect(RECORD_CANNOT_BE_OPENED_MESSAGE).toBe("ETMETA_RecordCannotBeOpened");
    expect(toast.warning).toHaveBeenCalledWith(NOT_OPENED_TEXT);
  });
});
