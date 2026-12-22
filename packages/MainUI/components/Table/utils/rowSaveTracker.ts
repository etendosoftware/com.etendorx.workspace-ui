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
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

/**
 * Saves of inline-edited rows that are in progress, one per row. Cancelling a row aborts its save, so a
 * request that has not left the browser yet is never sent and the row is not persisted after the user
 * discarded it.
 */
export interface RowSaveTracker {
  /** Registers a save of the row and returns the signal to pass to its request. */
  begin(rowId: string): AbortSignal;
  /** Removes the save once it finished, unless a newer save of the row replaced it. */
  end(rowId: string, signal: AbortSignal): void;
  /** Aborts the save in progress of the row. Returns whether there was one. */
  abort(rowId: string): boolean;
  /** The user cancels the row: aborts its save and refuses every save of the row until `clearCancelled`. */
  cancel(rowId: string): void;
  /** Whether the row was cancelled and no save of it may start or go on. */
  isCancelled(rowId: string): boolean;
  /** The cancel is over: the row can be saved again (an existing row can be edited a second time). */
  clearCancelled(rowId: string): void;
}

export function createRowSaveTracker(): RowSaveTracker {
  const controllers = new Map<string, AbortController>();
  const cancelled = new Set<string>();

  return {
    begin(rowId) {
      const controller = new AbortController();
      controllers.set(rowId, controller);
      return controller.signal;
    },
    end(rowId, signal) {
      if (controllers.get(rowId)?.signal === signal) controllers.delete(rowId);
    },
    abort(rowId) {
      const controller = controllers.get(rowId);
      if (!controller) return false;
      controller.abort();
      controllers.delete(rowId);
      return true;
    },
    cancel(rowId) {
      cancelled.add(rowId);
      this.abort(rowId);
    },
    isCancelled: (rowId) => cancelled.has(rowId),
    clearCancelled(rowId) {
      cancelled.delete(rowId);
    },
  };
}
