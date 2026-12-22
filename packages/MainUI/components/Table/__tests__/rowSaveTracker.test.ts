import { createRowSaveTracker } from "../utils/rowSaveTracker";

describe("createRowSaveTracker", () => {
  it("aborts the save in progress of a row", () => {
    const tracker = createRowSaveTracker();
    const signal = tracker.begin("row-1");

    expect(signal.aborted).toBe(false);
    expect(tracker.abort("row-1")).toBe(true);
    expect(signal.aborted).toBe(true);
  });

  it("does nothing when the row has no save in progress", () => {
    const tracker = createRowSaveTracker();

    expect(tracker.abort("row-1")).toBe(false);
  });

  it("keeps the saves of other rows", () => {
    const tracker = createRowSaveTracker();
    const first = tracker.begin("row-1");
    const second = tracker.begin("row-2");

    tracker.abort("row-1");

    expect(first.aborted).toBe(true);
    expect(second.aborted).toBe(false);
  });

  it("does not abort a save that already ended", () => {
    const tracker = createRowSaveTracker();
    const signal = tracker.begin("row-1");

    tracker.end("row-1", signal);

    expect(tracker.abort("row-1")).toBe(false);
    expect(signal.aborted).toBe(false);
  });

  it("ends only the save it was started for", () => {
    const tracker = createRowSaveTracker();
    const older = tracker.begin("row-1");
    const newer = tracker.begin("row-1");

    tracker.end("row-1", older);

    expect(tracker.abort("row-1")).toBe(true);
    expect(newer.aborted).toBe(true);
  });

  it("cancelling a row aborts its save and refuses further saves of it", () => {
    const tracker = createRowSaveTracker();
    const signal = tracker.begin("row-1");

    tracker.cancel("row-1");

    expect(signal.aborted).toBe(true);
    expect(tracker.isCancelled("row-1")).toBe(true);
    expect(tracker.isCancelled("row-2")).toBe(false);
  });

  it("cancelling a row with no save in progress still marks it", () => {
    const tracker = createRowSaveTracker();

    tracker.cancel("row-1");

    expect(tracker.isCancelled("row-1")).toBe(true);
  });

  it("clears the cancelled mark so the row can be saved again", () => {
    const tracker = createRowSaveTracker();
    tracker.cancel("row-1");

    tracker.clearCancelled("row-1");

    expect(tracker.isCancelled("row-1")).toBe(false);
  });
});
