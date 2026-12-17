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

import { fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { KIT_VERSION, buildModuleComponentKit, createLabels, html, labelLanguages, notify } from "../kit";

jest.mock("sonner", () => ({
  toast: { success: jest.fn(), warning: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

const DICTIONARY = {
  en: { title: "Packing", nested: { box: "Box" }, onlyEnglish: "Only in English" },
  es: { title: "Empaque", nested: { box: "Caja" } },
};

describe("kit labels", () => {
  it("looks a label up in the full language, its prefix and English, in that order", () => {
    expect(labelLanguages("es_ES")).toEqual(["es_ES", "es", "en_US", "en"]);
    expect(labelLanguages(undefined)).toEqual(["en_US", "en"]);
  });

  it("returns the text of the user's language, nested keys included", () => {
    const t = createLabels(DICTIONARY, "es_ES");

    expect(t("title")).toBe("Empaque");
    expect(t("nested.box")).toBe("Caja");
  });

  it("falls back to English, then to the key itself", () => {
    const t = createLabels(DICTIONARY, "es_ES");

    expect(t("onlyEnglish")).toBe("Only in English");
    expect(t("missing.key")).toBe("missing.key");
  });
});

describe("kit html", () => {
  it("renders JSX-like templates with React", () => {
    render(html`<button type="button" className="p-4">${"Pack"}</button>`);

    expect(screen.getByRole("button", { name: "Pack" })).toHaveClass("p-4");
  });
});

describe("kit notify", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows a toast of the given type that stays until closed", () => {
    notify({ type: "warning", title: "Partly packed", text: "2 lines pending" }, jest.fn());

    expect(toast.warning).toHaveBeenCalledWith(
      "Partly packed",
      expect.objectContaining({ duration: Number.POSITIVE_INFINITY })
    );
  });

  it("adds a link that opens the tab of a record", () => {
    const openTab = jest.fn();
    notify(
      { title: "Done", text: "Packed", link: { label: "Check status here", tabId: "T1", recordId: "R1" } },
      openTab
    );

    const options = (toast.success as jest.Mock).mock.calls[0][1];
    render(options.description);
    fireEvent.click(screen.getByRole("button", { name: "Check status here" }));

    expect(openTab).toHaveBeenCalledWith("T1", "R1");
  });
});

describe("buildModuleComponentKit", () => {
  it("lends the component the opening script's call and OB, the user, the language and the UI pieces", () => {
    const scope = { callAction: jest.fn(), OB: { NewUI: {} } };
    const openTab = jest.fn();
    const kit = buildModuleComponentKit({ scope, language: "es_ES", userId: "100", openTab });

    expect(kit.version).toBe(KIT_VERSION);
    expect(kit.callAction).toBe(scope.callAction);
    expect(kit.OB).toBe(scope.OB);
    expect(kit.user).toEqual({ id: "100" });
    expect(kit.labels(DICTIONARY)("title")).toBe("Empaque");
    expect(Object.keys(kit.ui)).toEqual(
      expect.arrayContaining(["Button", "FormInput", "BarcodeInputRow", "ErrorAlert", "ConfirmDialog", "icons"])
    );
    expect(Object.keys(kit.ui.icons)).toEqual(expect.arrayContaining(["close", "key", "mail"]));
    kit.openTab("T1", "R1");
    expect(openTab).toHaveBeenCalledWith("T1", "R1");
    expect(Object.isFrozen(kit)).toBe(true);
  });
});
