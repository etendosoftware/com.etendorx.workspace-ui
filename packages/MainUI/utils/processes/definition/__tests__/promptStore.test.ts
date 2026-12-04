import { clearPrompt, getPrompt, showPrompt, subscribePrompt } from "@/utils/processes/definition/promptStore";

describe("promptStore", () => {
  afterEach(() => clearPrompt());

  it("shows a prompt with its message until it is cleared, notifying the subscribers", () => {
    const listener = jest.fn();
    const unsubscribe = subscribePrompt(listener);

    showPrompt("Sending invoices...");
    expect(getPrompt()).toBe("Sending invoices...");
    clearPrompt();
    expect(getPrompt()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    showPrompt();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getPrompt()).toBe("");
  });

  it("does not notify when there is no prompt to clear", () => {
    const listener = jest.fn();
    subscribePrompt(listener);
    clearPrompt();
    expect(listener).not.toHaveBeenCalled();
  });
});
