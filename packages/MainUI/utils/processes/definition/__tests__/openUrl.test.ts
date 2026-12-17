import {
  openExternalWindow,
  openExternalWindowHandle,
  parseOpenUrlPayload,
  WINDOW_CLOSE_POLL_MS,
  watchWindowClose,
} from "@/utils/processes/definition/openUrl";

const URL = "https://bank.example.com/authorize";

describe("parseOpenUrlPayload", () => {
  it("reads refreshOnClose with the rest of the hand-off", () => {
    expect(
      parseOpenUrlPayload({ type: "openUrl", url: URL, refreshOnClose: true, windowFeatures: "width=10" })
    ).toEqual({
      url: URL,
      erpHosted: undefined,
      closeModal: undefined,
      refreshRecord: undefined,
      refreshOnClose: true,
      windowFeatures: "width=10",
    });
  });

  it("ignores a refreshOnClose that is not a boolean", () => {
    expect(parseOpenUrlPayload({ type: "openUrl", url: URL, refreshOnClose: "yes" })?.refreshOnClose).toBeUndefined();
  });
});

describe("openExternalWindowHandle", () => {
  it("returns the opened window, or null when the browser blocked it", () => {
    const opened = { closed: false } as Window;
    const opener = jest.fn(() => opened);
    expect(openExternalWindowHandle({ url: URL, windowFeatures: "width=10" }, opener)).toBe(opened);
    expect(opener).toHaveBeenCalledWith(URL, "_blank", "width=10");
    expect(openExternalWindowHandle({ url: URL }, () => null)).toBeNull();
  });

  it("keeps openExternalWindow telling only whether it opened", () => {
    expect(openExternalWindow({ url: URL }, () => ({}) as Window)).toBe(true);
    expect(openExternalWindow({ url: URL }, () => null)).toBe(false);
  });
});

describe("watchWindowClose", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("calls back once when the window closes, then stops watching", () => {
    const win = { closed: false };
    const onClose = jest.fn();
    watchWindowClose(win, onClose);

    jest.advanceTimersByTime(WINDOW_CLOSE_POLL_MS * 2);
    expect(onClose).not.toHaveBeenCalled();

    win.closed = true;
    jest.advanceTimersByTime(WINDOW_CLOSE_POLL_MS * 3);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stops watching when asked", () => {
    const win = { closed: false };
    const onClose = jest.fn();
    const stop = watchWindowClose(win, onClose);

    stop();
    win.closed = true;
    jest.advanceTimersByTime(WINDOW_CLOSE_POLL_MS * 2);
    expect(onClose).not.toHaveBeenCalled();
  });
});
