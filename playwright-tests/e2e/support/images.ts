import { expect, type Locator } from "@playwright/test";

/** Width of the image as the browser decoded it: 0 while it loads and when it failed to load. */
export function naturalWidth(image: Locator): Promise<number> {
  return image.evaluate((element: HTMLImageElement) => element.naturalWidth);
}

/**
 * Waits until the image shows the picture `expectedWidth` pixels wide, or any picture when no width is given. A
 * broken image never gets a width, so this also fails when the server did not answer the image.
 */
export async function expectImageLoaded(image: Locator, expectedWidth?: number): Promise<void> {
  const width = expect.poll(() => naturalWidth(image), { message: "the image did not load" });
  if (expectedWidth === undefined) {
    await width.toBeGreaterThan(0);
  } else {
    await width.toBe(expectedWidth);
  }
}
