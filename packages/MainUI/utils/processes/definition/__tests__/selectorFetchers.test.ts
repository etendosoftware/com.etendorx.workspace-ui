import { getOptionsFetcher, registerOptionsFetcher } from "../selectorFetchers";

describe("selector option fetchers", () => {
  it("finds a selector's fetcher by its form and field, and forgets it once removed", () => {
    const form = {};
    const fetcher = jest.fn(async () => [{ id: "A" }]);

    const unregister = registerOptionsFetcher(form, "document_action", fetcher);
    expect(getOptionsFetcher(form, "document_action")).toBe(fetcher);
    expect(getOptionsFetcher({}, "document_action")).toBeUndefined();

    unregister();
    expect(getOptionsFetcher(form, "document_action")).toBeUndefined();
  });

  it("keeps a newer fetcher when an older registration is removed", () => {
    const form = {};
    const older = registerOptionsFetcher(form, "document_action", async () => []);
    const newer = async () => [{ id: "B" }];
    registerOptionsFetcher(form, "document_action", newer);

    older();

    expect(getOptionsFetcher(form, "document_action")).toBe(newer);
  });
});
