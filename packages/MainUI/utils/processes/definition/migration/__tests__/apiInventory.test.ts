import { inventoryMissingApis, renderInventory } from "@/utils/processes/definition/migration/apiInventory";

const file = (module: string, content: string, path = "js/process.js") => ({ module, path, content });

describe("inventoryMissingApis", () => {
  it("lists the OB paths and members the New UI does not offer, the most used first", () => {
    const missing = inventoryMissingApis([
      file("com.acme", "OB.Utilities.getLocationUrlWithoutFragment(); view.isShowingForm; view.isShowingForm;"),
      file("com.other", "view.isShowingForm; grid.selectedIds;"),
    ]);

    expect(missing).toEqual([
      { api: "view.isShowingForm", uses: 3, files: ["com.acme/js/process.js", "com.other/js/process.js"] },
      { api: "grid.selectedIds", uses: 1, files: ["com.other/js/process.js"] },
      { api: "OB.Utilities.getLocationUrlWithoutFragment", uses: 1, files: ["com.acme/js/process.js"] },
    ]);
  });

  it("does not list what the New UI offers", () => {
    const code = [
      "OB.I18N.getLabel('x'); OB.MessageBar.TYPE_ERROR; OB.RemoteCallManager.call();",
      "view.theForm.getItem('a'); view.messageBar.setMessage(); view.selectedRecords;",
      "form.getItem('a'); item.setValue(1); item.valueMap; grid.getSelectedRecords(); grid.ID;",
      "isc.confirm('?'); isc.OBMessageBar.TYPE_INFO;",
    ].join("\n");
    expect(inventoryMissingApis([file("com.acme", code)])).toEqual([]);
  });

  it("does not list the module namespaces nor the properties a script adds itself", () => {
    const code = "OB.ACME = OB.ACME || {};\nOB.ACME.Report.total(); form._pending = true; view._flag;";
    expect(inventoryMissingApis([file("com.acme", code)])).toEqual([]);
  });

  it("maps the usual receiver names to their API object", () => {
    const missing = inventoryMissingApis([file("com.acme", "theForm.validate(); viewGrid.isReady();")]);
    expect(missing.map((entry) => entry.api)).toEqual(["form.validate", "grid.isReady"]);
  });

  it("ignores comments and texts and members of other objects", () => {
    const code = "// view.isShowingForm\nconst t = 'grid.isReady'; params.view.ok; record.grid.isReady;";
    expect(inventoryMissingApis([file("com.acme", code)])).toEqual([]);
  });
});

describe("renderInventory", () => {
  it("renders a Markdown table", () => {
    expect(renderInventory([{ api: "view.isShowingForm", uses: 2, files: ["a.js", "b.js"] }])).toBe(
      "| API | Uses | Files | Where |\n|---|---|---|---|\n| `view.isShowingForm` | 2 | 2 | a.js, b.js |"
    );
  });
});
