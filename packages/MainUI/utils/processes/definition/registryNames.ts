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
 * Names shared by the hook binding (`classicFunctionNames.ts`) and the migration tooling (`migration/`). Kept free
 * of imports so the tooling can load it outside the application.
 */

export type HookKind = "onLoad" | "onProcess" | "onRefresh" | "onParameterChange" | "onGridLoad";

/** Namespace, under `OB`, of the hooks registered by identifier. */
export const NEW_UI_REGISTRY = "NewUI";
export const PROCESS_REGISTRY = "processes";
export const PARAMETER_REGISTRY = "parameters";

export type RegistryName = typeof PROCESS_REGISTRY | typeof PARAMETER_REGISTRY;

/** A Classic function name: `OB` followed by identifiers. Only such names are turned into code. */
export const CLASSIC_NAME_PATTERN = /^OB(?:\.[A-Za-z_$][\w$]*)+$/;
