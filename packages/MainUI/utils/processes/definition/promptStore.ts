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

/**
 * `isc.showPrompt(message)` / `isc.clearPrompt()`: the "processing" indicator a Classic script shows while it waits
 * for the server. A React-free store, drawn by the process dialog host as a busy indicator with the message.
 */

type Listener = () => void;

const listeners = new Set<Listener>();
let current: string | null = null;

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribePrompt(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The message of the prompt being shown, or null when there is none. */
export function getPrompt(): string | null {
  return current;
}

/** Shows the processing indicator with a message (Classic `isc.showPrompt`). */
export function showPrompt(message = ""): void {
  current = String(message);
  notify();
}

/** Hides the processing indicator (Classic `isc.clearPrompt`). */
export function clearPrompt(): void {
  if (current === null) {
    return;
  }
  current = null;
  notify();
}
