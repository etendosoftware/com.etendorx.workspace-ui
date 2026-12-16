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

import { type KeyboardEvent, useCallback, useRef, useState } from "react";
import type { ISelectInput, Option } from "./types";
import { findTypedOption } from "./typeToSelect";

/** Time without typing after which the next letter starts a new text, as in the selects of the browsers. */
export const TYPING_PAUSE_MS = 1000;

const SPACE = " ";
/** Keys that would edit the text of the field, which always shows the selected option. */
const EDITING_KEYS = new Set(["Backspace", "Delete"]);

interface UseTypeToSelectParams {
  enabled: boolean;
  options: readonly Option[];
  value?: Option | null;
  onChange?: ISelectInput["onChange"];
  onKeyDown?: ISelectInput["onKeyDown"];
}

const isCharacter = ({ key, ctrlKey, altKey, metaKey }: KeyboardEvent): boolean =>
  key.length === 1 && !ctrlKey && !altKey && !metaKey;

/**
 * Selects an option by typing the start of its name, without opening the list (see `findTypedOption`). When the
 * letters typed match nothing, the last one starts a new text.
 *
 * @param params the options, the selected one and the handlers of the select; when not `enabled`, the keys keep
 *   their usual behaviour
 * @returns the key handler, and the name of the option just selected, to announce it to a screen reader
 */
export function useTypeToSelect({ enabled, options, value, onChange, onKeyDown }: UseTypeToSelectParams) {
  const typedRef = useRef({ text: "", at: 0 });
  const [typedOption, setTypedOption] = useState<Option | null>(null);

  const selectByCharacter = useCallback(
    (event: KeyboardEvent, character: string) => {
      const now = Date.now();
      const previousText = now - typedRef.current.at < TYPING_PAUSE_MS ? typedRef.current.text : "";
      if (character === SPACE && !previousText) return;

      let text = previousText + character;
      let option = findTypedOption(options, value?.id, text);
      if (!option) {
        text = character;
        option = findTypedOption(options, value?.id, text);
      }
      typedRef.current = { text, at: now };

      if (!option || option.id === value?.id) return;
      setTypedOption(option);
      onChange?.(event, option);
    },
    [options, value, onChange]
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event);
      if (!enabled) return;
      if (isCharacter(event)) {
        event.preventDefault();
        selectByCharacter(event, event.key);
      } else if (EDITING_KEYS.has(event.key)) {
        event.preventDefault();
      }
    },
    [enabled, onKeyDown, selectByCharacter]
  );

  // Only while it is still the selected one: choosing with the mouse or the arrows is already announced
  const announcement = typedOption && typedOption.id === value?.id ? typedOption.title : "";

  return { handleKeyDown, announcement };
}
