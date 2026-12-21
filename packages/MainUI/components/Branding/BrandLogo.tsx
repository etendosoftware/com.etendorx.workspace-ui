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

"use client";

import { type ReactNode, useCallback, useState } from "react";
import { logger } from "@/utils/logger";

/**
 * The logos were loaded in Classic for other slots and sizes: they keep a fixed height and a proportional width, on
 * a neutral background in dark mode so that a dark logo stays visible.
 */
const BRAND_LOGO_CLASS = "w-auto max-w-full object-contain rounded-sm bg-(--ui-brand-logo-bg)";

export interface BrandLogoProps {
  /** URL of the logo; `null` when it is not configured. */
  src: string | null;
  /** Accessible name of the logo. */
  alt: string;
  /** Address the logo opens in another tab, as Classic's login logos; none when not set. */
  href?: string | null;
  /** What shows when there is no logo or it fails to load: the Etendo logo. */
  fallback?: ReactNode;
  /** Height of the logo (e.g. `h-8`) and its placement. */
  className: string;
  /** Called when the logo fails to load, for a fallback the caller draws itself. */
  onLoadError?: () => void;
  "data-testid"?: string;
}

/**
 * A logo configured in Classic, with the Etendo logo as fallback. A logo that fails to load is reported in the
 * console only, without a notice to the user.
 */
export default function BrandLogo({
  src,
  alt,
  href,
  fallback = null,
  className,
  onLoadError,
  "data-testid": dataTestId,
}: BrandLogoProps) {
  // The failed URL, not a flag: a new logo (e.g. after a role change) is tried again.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const handleError = useCallback(() => {
    logger.warn(`Could not load the logo ${src}; showing the Etendo logo`);
    setFailedSrc(src);
    onLoadError?.();
  }, [src, onLoadError]);

  if (!src || failedSrc === src) {
    return <>{fallback}</>;
  }

  const image = (
    <img
      src={src}
      alt={alt}
      onError={handleError}
      className={`${className} ${BRAND_LOGO_CLASS}`}
      data-testid={dataTestId}
    />
  );

  if (!href) {
    return image;
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full">
      {image}
    </a>
  );
}
