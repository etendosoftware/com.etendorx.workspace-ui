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

import { Metadata } from "../metadata";

const LABELS = { ETMETA_NewUIHookFailed: "%0 failed: %1" };
const PERSISTED_LABELS_KEY = "etendo_metadata_labels-en_US";

describe("Metadata labels", () => {
  let requestSpy: jest.SpyInstance;

  beforeEach(() => {
    localStorage.clear();
    Metadata.setLanguage("en_US");
    Metadata.clearLabelsCache();
    requestSpy = jest.spyOn(Metadata.client, "request").mockResolvedValue({ data: LABELS, ok: true } as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("requests the labels once and keeps them for the page", async () => {
    await expect(Metadata.getLabels()).resolves.toEqual(LABELS);
    await expect(Metadata.getLabels()).resolves.toEqual(LABELS);

    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(requestSpy).toHaveBeenCalledWith("meta/labels");
  });

  it("does not persist the labels in localStorage, so a reload asks the ERP again", async () => {
    await Metadata.getLabels();

    expect(localStorage.getItem(PERSISTED_LABELS_KEY)).toBeNull();
  });

  it("requests them again after the labels cache is cleared", async () => {
    await Metadata.getLabels();
    Metadata.clearLabelsCache();
    await Metadata.getLabels();

    expect(requestSpy).toHaveBeenCalledTimes(2);
  });

  it("removes the labels earlier versions persisted in localStorage", () => {
    localStorage.setItem(PERSISTED_LABELS_KEY, JSON.stringify({ value: LABELS, updatedAt: Date.now() }));

    Metadata.setBaseUrl();

    expect(localStorage.getItem(PERSISTED_LABELS_KEY)).toBeNull();
  });
});
