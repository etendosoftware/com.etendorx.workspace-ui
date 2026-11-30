import { createContext, useContext } from "react";

/**
 * Whether the process defaults (the answer of the server to the opening of the process) have arrived.
 * A parameter that depends on its options must wait for them: a value it writes before them is kept over the
 * defaults, because the form keeps the values the user changed (ETP-6344). Without a provider, for example in
 * a nested modal, the defaults count as ready.
 */
export const ProcessDefaultsReadyContext = createContext<boolean>(true);

export const useProcessDefaultsReady = (): boolean => useContext(ProcessDefaultsReadyContext);
