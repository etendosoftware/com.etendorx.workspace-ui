import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { extractBearerToken } from "@/lib/auth";
import { getErpAuthHeaders } from "../../_utils/forwardConfig";
import { setErpSessionCookie, getErpCsrfToken } from "../../_utils/sessionStore";
import { SLUGS_CATEGORIES, SLUGS_METHODS, URL_MUTATION } from "@/app/api/_utils/slug/constants";
import {
  detectCharset,
  isBinaryContentType,
  createHtmlResponse,
  rewriteHtmlResourceUrls,
  buildErpErrorCodeHeaders,
  resolveErpErrorStatus,
} from "./route.helpers";
import { withCompression } from "../../_utils/compression";

type RequestBody = string | ReadableStream<Uint8Array> | Uint8Array | undefined;
// Custom error class for ERP requests
class ErpRequestError extends Error {
  public readonly status: number;
  public readonly statusText: string;
  public readonly slug: string;
  public readonly errorText: string;

  constructor({
    message,
    status,
    statusText,
    slug,
    errorText,
  }: { message: string; status: number; statusText: string; slug?: string; errorText: string }) {
    super(message);
    this.name = "ErpRequestError";
    this.status = status;
    this.statusText = statusText;
    this.slug = slug || "";
    this.errorText = errorText;
  }
}

// Helper to build ERP URL for cached requests
function buildCachedErpUrl(slug: string, method: string, queryParams: string): string {
  const baseUrl = process.env.ETENDO_CLASSIC_URL;
  let erpUrl: string;

  if (slug.includes(SLUGS_CATEGORIES.COPILOT)) {
    erpUrl = `${baseUrl}/sws/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.UTILITY)) {
    erpUrl = `${baseUrl}/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.ATTACHMENTS) || slug.startsWith(SLUGS_CATEGORIES.NOTES)) {
    erpUrl = `${baseUrl}/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.OPENBRAVO_KERNEL)) {
    erpUrl = `${baseUrl}/${slug}`;
  } else {
    erpUrl = `${baseUrl}/sws/com.etendoerp.metadata.${slug}`;
  }

  if (method === "GET" && queryParams) {
    erpUrl += queryParams;
  }

  return erpUrl;
}

// Cached function for generic ERP requests
const getCachedErpData = unstable_cache(
  async (userToken: string, slug: string, method: string, body: string, contentType: string, queryParams = "") => {
    const erpUrl = buildCachedErpUrl(slug, method, queryParams);
    const slugContainsCopilot = slug.includes(SLUGS_CATEGORIES.COPILOT);

    // Get ERP auth headers including Cookie from sessionStore
    const authHeaders = getErpAuthHeaders(userToken);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${userToken}`,
      Accept: slugContainsCopilot ? "text/event-stream" : "application/json",
    };

    // Add Cookie header if available (includes JSESSIONID from sessionStore)
    if (authHeaders.cookieHeader) {
      headers.Cookie = authHeaders.cookieHeader;
    }

    if (method !== "GET" && body) {
      headers["Content-Type"] = contentType;
    }

    const response = await fetch(erpUrl, {
      method: method,
      headers,
      body: method === "GET" ? undefined : body,
    });

    if (!response.ok) {
      // NOTE: Handle ERP request errors
      // NOTE: use 404 for copilot to indicate not installed (except a 401), otherwise use the actual response status
      const defaultResponseStatus = resolveErpErrorStatus(slugContainsCopilot, response.status);
      const errorText = await response.text();
      throw new ErpRequestError({
        message: `ERP request failed for slug ${slug}: ${defaultResponseStatus} ${response.statusText}. ${errorText}`,
        status: defaultResponseStatus,
        statusText: response.statusText,
        slug,
        errorText,
      });
    }

    const responseContentType = response.headers.get("content-type");
    if (responseContentType?.includes("text/event-stream")) {
      return { stream: response.body, headers: response.headers };
    }

    return response.json();
  },
  ["erp_logic_v1"]
);

/**
 * Determines if a route should bypass caching (mutations or non-GET requests)
 * @param slug - The API slug path
 * @param method - HTTP method
 * @returns true if this is a mutation route that should not be cached
 */
function isMutationRoute(slug: string, method: string): boolean {
  return (
    slug.includes(SLUGS_METHODS.CREATE) ||
    slug.includes(SLUGS_METHODS.UPDATE) ||
    slug.includes(SLUGS_METHODS.DELETE) ||
    slug.includes(SLUGS_CATEGORIES.COPILOT) || // All copilot routes should bypass cache for real-time data
    slug.startsWith(SLUGS_CATEGORIES.NOTES) || // Notes servlet needs session cookies
    slug.startsWith(SLUGS_CATEGORIES.ATTACHMENTS) || // Attachments servlet needs session cookies and multipart/form-data
    slug.startsWith(SLUGS_CATEGORIES.LEGACY) || // Legacy servlets need session cookies
    slug.startsWith("das/") ||
    slug.startsWith("org.openbravo.client.kernel") ||
    // Static resources and direct handling
    slug.startsWith("web/") ||
    slug.startsWith("ad_forms/") ||
    slug.startsWith("org.openbravo") ||
    slug.startsWith("etendo/") ||
    slug.startsWith("info/") ||
    slug.startsWith("utility/ShowImage") ||
    // Dashboard, widget and favorites data are user/role-specific and change on every
    // interaction — never serve them from the Next.js Data Cache.
    slug.includes("meta/dashboard/") ||
    slug.includes("meta/widget/") ||
    slug.includes("meta/favorites") ||
    // Recent items are rewritten on every menu access and shared across devices — a cached GET would
    // keep serving the list as it was at login for the whole life of the token.
    slug.includes("meta/recent-items") ||
    // Recent documents are added on every form visit and removed when their record no longer exists
    // (ETP-6431): a cached GET would bring a removed document back after a reload.
    slug.includes("meta/recent-documents") ||
    // The per-user grid configuration is rewritten whenever the user resizes, pins, hides or
    // reorders a column; a cached GET would restore the layout as it was at login.
    slug.includes("meta/grid-configuration") ||
    // Process monitor polls must always reach the backend: a cached GET would freeze the executions.
    slug.includes("meta/process-monitor") ||
    // The instance purpose is global and changes once it is configured: a cached GET would keep telling
    // the session it still has to configure it, since the Data Cache never revalidates.
    slug.includes("meta/instance-purpose") ||
    // Form personalization changes whenever a user saves or discards it, and the cache never revalidates:
    // a cached GET would keep serving the layout as it was when the form was first opened.
    slug.includes("meta/form-personalization") ||
    // Preferences are written during the session ("Never show this message again", OB.PropertyStore.set) and
    // classic reads them again on every page load: a cached GET would bring back the values of the login.
    slug.includes("meta/preferences") ||
    // The session payload reflects mutations that do not change the token (and therefore not the
    // cache key), such as a password change clearing the expired flag. Caching it would keep serving
    // the pre-mutation state indefinitely — the cache has no revalidation window.
    slug.includes("meta/session") ||
    // The interface texts (AD_MESSAGE) change when a module is installed or updated, not with the token: a
    // cached GET would keep serving the texts of the login for the whole life of the token, even though the
    // backend answers with an ETag that changes with the modules.
    slug.includes("meta/labels") ||
    method !== "GET"
  );
}

/** Determines if a URL should bypass caching (mutations or non-GET requests)
 * @param url - The full request URL
 * @returns true if this is a mutation URL that should not be cached
 */
function isMutationUrl(url: string): boolean {
  return url.includes(URL_MUTATION.COMPUTE_WINDOW) || url.includes(URL_MUTATION.CLONE_RECORDS);
}

/**
 * Builds headers for ERP requests including auth and CSRF tokens
 * @param userToken - Bearer token for authentication
 * @param request - Original request for extracting ERP headers
 * @param method - HTTP method
 * @param requestBody - Request body (if any)
 * @param contentType - Content type header
 * @returns Headers object for the ERP request
 */
function buildErpHeaders(
  userToken: string,
  request: Request,
  method: string,
  requestBody: RequestBody,
  contentType: string,
  slug?: string
): Record<string, string> {
  // Determine Accept header based on slug
  let acceptHeader = "application/json";
  if (slug?.includes("copilot")) {
    acceptHeader = "text/event-stream";
  } else if (
    slug?.startsWith(SLUGS_CATEGORIES.LEGACY) ||
    slug?.startsWith("ad_forms/") ||
    slug?.startsWith("web/") ||
    slug?.startsWith("org.openbravo") ||
    slug?.startsWith("etendo/") ||
    slug?.startsWith("info/")
  ) {
    acceptHeader = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${userToken}`,
    Accept: acceptHeader,
  };

  if (method !== "GET" && requestBody) {
    headers["Content-Type"] = contentType;
  }

  // Use the combined ERP auth headers (cookie + CSRF token)
  // Check for X-CSRF-Token in the incoming request headers first
  const requestCsrfToken = request.headers.get("X-CSRF-Token") || request.headers.get("x-csrf-token");
  const { cookieHeader, csrfToken } = getErpAuthHeaders(request, userToken, requestCsrfToken);

  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  if (csrfToken) {
    // Some endpoints expect X-CSRF-Token, others just CSRF-Token or X-Csrf-Token
    headers["X-CSRF-Token"] = csrfToken;
  }

  // Normalize referer header and ensure window context for metadata requests.
  const originalReferer = request.headers.get("referer") || "";
  if (originalReferer) {
    headers["referer"] = originalReferer;
    headers["Referer"] = originalReferer;
  }

  const url = new URL(request.url);
  const slugParts = url.pathname.split("/api/erp/")[1]?.split("/") || [];

  if (slugParts[0] === "meta" && slugParts[1] === "window" && slugParts[2]) {
    const windowId = slugParts[2];
    const currentReferer = headers["referer"] || "";
    if (!currentReferer.includes("window?")) {
      const baseUrl = url.origin;
      const spoofedReferer = `${baseUrl}/window?wi_0=${windowId}`;
      headers["referer"] = spoofedReferer;
      headers["Referer"] = spoofedReferer;
    }
  }

  return headers;
}

/**
 * Handles mutation requests (non-cached) to the ERP system
 * @param erpUrl - Target ERP URL
 * @param method - HTTP method
 * @param headers - Request headers
 * @param requestBody - Request body (string or stream for multipart)
 * @returns Response data from ERP
 */
/**
 * Manually follows HTTP redirects to preserve the `Cookie` header.
 * Node's native fetch drops request cookies across redirects.
 */
async function followRedirects(
  response: Response,
  erpUrl: string,
  method: string,
  headers: Record<string, string>,
  requestBody: RequestBody
): Promise<Response> {
  const location = response.headers.get("location")!;
  const redirectUrl = location.startsWith("http") ? location : new URL(location, erpUrl).toString();

  // 301, 302, 303 conventionally change POST to GET. 307 & 308 preserve the method.
  const isPostToGet =
    (response.status === 301 || response.status === 302 || response.status === 303) && method !== "GET";
  const nextMethod = isPostToGet ? "GET" : method;

  const nextHeaders = { ...headers };
  if (isPostToGet) {
    delete nextHeaders["Content-Type"];
  }

  const nextFetchOptions: RequestInit = {
    method: nextMethod,
    headers: nextHeaders,
    body: (isPostToGet ? undefined : requestBody) as any,
    redirect: "manual",
  };

  if (!isPostToGet && typeof ReadableStream !== "undefined" && requestBody instanceof ReadableStream) {
    // duplex is required for streaming bodies in Node.js fetch
    // @ts-expect-error - duplex is required for streaming but not in types yet
    nextFetchOptions.duplex = "half";
  }

  return await fetch(redirectUrl, nextFetchOptions);
}

/**
 * Handles HTML, EventStream, and Binary content types for mutation responses.
 */
async function handleHtmlStreamAndBinary(
  response: Response,
  responseContentType: string | null
): Promise<unknown | null> {
  // Check if response is a stream
  if (responseContentType?.includes("text/event-stream")) {
    return { stream: response.body, headers: response.headers };
  }

  // Check if response is a binary file (for downloads)
  if (responseContentType && isBinaryContentType(responseContentType)) {
    return { binaryFile: response };
  }

  // Read response with proper encoding detection
  const responseBuffer = await response.arrayBuffer();
  const encoding = detectCharset(responseContentType);
  const responseText = new TextDecoder(encoding).decode(responseBuffer);

  // Check if response is HTML
  if (
    responseContentType?.toLowerCase().includes("text/html") ||
    responseText.trim().toLowerCase().startsWith("<html") ||
    responseText.trim().toLowerCase().startsWith("<!doctype html")
  ) {
    const rewrittenHtml = rewriteHtmlResourceUrls(
      responseText,
      process.env.ETENDO_CLASSIC_HOST || process.env.ETENDO_CLASSIC_URL
    );
    const htmlResponse = createHtmlResponse(rewrittenHtml, response);

    const setCookie = response.headers.get("set-cookie");
    if (setCookie) {
      htmlResponse.headers.set("set-cookie", setCookie);
    }

    return { htmlContent: htmlResponse };
  }

  return responseText;
}

/**
 * Final parsing of the mutation response, handling legacy errors and JSON.
 */
function parseFinalMutationResponse(responseText: string): unknown {
  // Check if response is JavaScript error from Etendo
  if (responseText.startsWith("OB.KernelUtilities.handleSystemException(")) {
    const match = responseText.match(/OB\.KernelUtilities\.handleSystemException\('(.+)'\);/);
    const errorMessage = match ? match[1] : responseText;
    throw new Error(`Backend error: ${errorMessage}`);
  }

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(`Invalid JSON response from backend: ${responseText.substring(0, 200)}...`);
  }
}

/**
 * Persists the ERP `JSESSIONID` returned by Classic back into the per-token session
 * store, so the backend HTTP session stays sticky across requests. Without this the
 * cookie is captured only at login and goes stale when Classic rotates the session
 * (or the in-memory store is lost), causing every request to get a fresh, empty
 * session. Session-dependent legacy servlets (e.g. UsedByLink, which reads the current
 * record from `<windowId>|<keyColumn>` set by a prior FIC/SETSESSION) then fail.
 */
function captureErpSessionCookie(userToken: string | null | undefined, response: Response): void {
  if (!userToken) return;
  const setCookie = response?.headers?.get?.("set-cookie");
  if (!setCookie) return;
  const match = setCookie.match(/JSESSIONID=([^;,\s]+)/i);
  if (!match) return;
  try {
    setErpSessionCookie(userToken, {
      cookieHeader: `JSESSIONID=${match[1]}`,
      csrfToken: getErpCsrfToken(userToken),
    });
  } catch {
    // Never let session-store bookkeeping break the proxied request.
  }
}

/**
 * Handles mutation requests (non-cached) to the ERP system
 */
async function handleMutationRequest(
  erpUrl: string,
  method: string,
  headers: Record<string, string>,
  requestBody: RequestBody,
  userToken?: string
): Promise<unknown> {
  const fetchOptions: RequestInit = {
    method,
    headers,
    body: requestBody as any,
    redirect: "manual",
  };

  if (typeof ReadableStream !== "undefined" && requestBody instanceof ReadableStream) {
    // duplex is required for streaming bodies in Node.js fetch
    // @ts-expect-error - duplex is required for streaming but not in types yet
    fetchOptions.duplex = "half";
  }

  let response = await fetch(erpUrl, fetchOptions);
  captureErpSessionCookie(userToken, response);

  if (response.status >= 300 && response.status < 400 && response.headers.has("location")) {
    response = await followRedirects(response, erpUrl, method, headers, requestBody);
    captureErpSessionCookie(userToken, response);
  }

  if (!response.ok) {
    const status = resolveErpErrorStatus(erpUrl.includes("copilot"), response.status);
    const errorText = await response.text();
    throw new ErpRequestError({
      message: `ERP request failed: ${status} ${response.statusText}. ${errorText}`,
      status,
      statusText: response.statusText,
      errorText,
    });
  }

  const result = await handleHtmlStreamAndBinary(response, response.headers.get("content-type"));
  if (result !== null && typeof result === "object") {
    return result;
  }

  return parseFinalMutationResponse(result as string);
}

/**
 * Window, tab and menu definitions are answered by com.etendoerp.metadata with an ETag computed from
 * the body. They skip the Next.js Data Cache (which never revalidates) and pass the conditional
 * headers through, so the browser HTTP cache revalidates them and an unchanged definition costs
 * a 304 instead of 1–3 MB.
 *
 * The module extension scripts (`meta/ui-extensions`) follow the same path: their ETag is built from the deployed
 * files, so a reload costs a 304 until a module deployment (e.g. smartbuild) changes a script. So do the labels
 * (`meta/labels`): their ETag changes when a message or its translation changes, so a new text is seen on reload.
 */
function isRevalidatedMetadataRoute(slug: string, method: string): boolean {
  return method === "GET" && /^meta\/(?:(?:window|tab)\/[^/]+|menu|ui-extensions|labels)$/.test(slug);
}

const REVALIDATION_RESPONSE_HEADERS = ["content-type", "etag", "cache-control"];

async function handleRevalidatedMetadataRequest(
  request: Request,
  erpUrl: string,
  userToken: string,
  slug: string
): Promise<Response> {
  const headers = buildErpHeaders(userToken, request, "GET", undefined, "", slug);
  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch) {
    headers["If-None-Match"] = ifNoneMatch;
  }

  const response = await fetch(erpUrl, { method: "GET", headers, cache: "no-store" });
  captureErpSessionCookie(userToken, response);

  if (!response.ok && response.status !== 304) {
    const errorText = await response.text();
    throw new ErpRequestError({
      message: `ERP request failed: ${response.status} ${response.statusText}. ${errorText}`,
      status: response.status,
      statusText: response.statusText,
      slug,
      errorText,
    });
  }

  const responseHeaders = new Headers();
  for (const name of REVALIDATION_RESPONSE_HEADERS) {
    const value = response.headers.get(name);
    if (value) {
      responseHeaders.set(name, value);
    }
  }

  return new Response(response.status === 304 ? null : response.body, {
    status: response.status,
    headers: responseHeaders,
  });
}

async function handleERPRequest(request: Request, params: Promise<{ slug: string[] }>, method: string) {
  try {
    const resolvedParams = await params;
    const slug = resolvedParams.slug.join("/");

    const userToken = extractBearerToken(request);
    if (!userToken) {
      return unauthorizedResponse();
    }

    const erpUrl = buildErpUrl(slug, request.url);

    if (isRevalidatedMetadataRoute(slug, method)) {
      return await handleRevalidatedMetadataRequest(request, erpUrl, userToken, slug);
    }

    const requestBody = await getRequestBody(request, method);
    const contentType = getContentType(request);

    const data = await fetchErpData({
      slug,
      method,
      userToken,
      erpUrl,
      request,
      requestBody,
      contentType,
    });

    if (isCopilotStream(slug, data)) {
      return handleStreamResponse(data as { stream: ReadableStream; headers: Headers });
    }

    if (isBinaryFile(data)) {
      return handleBinaryFileResponse(data as { binaryFile: Response });
    }

    if (isHtmlContent(data)) {
      return handleHtmlContentResponse(data as { htmlContent: Response });
    }

    return NextResponse.json(data);
  } catch (error: unknown) {
    return handleError(error, params);
  }
}

// Helper: Build ERP URL
function buildErpUrl(slug: string, requestUrl: string): string {
  let erpUrl: string;
  if (slug.startsWith(SLUGS_CATEGORIES.ATTACHMENTS) || slug.startsWith(SLUGS_CATEGORIES.NOTES)) {
    // Attachments servlet uses direct mapping (e.g., /attachments)
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.LEGACY)) {
    // Legacy servlets use direct mapping (e.g., /meta/legacy/ad_forms/about.html)
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.SWS)) {
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/${slug}`;
  } else if (slug.startsWith("das/") || slug.startsWith("org.openbravo.client.kernel")) {
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.COPILOT)) {
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/sws/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.OPENBRAVO_KERNEL)) {
    // Openbravo kernel servlet uses direct mapping (no metadata prefix)
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/${slug}`;
  } else if (
    slug.startsWith("web/") ||
    slug.startsWith("ad_forms/") ||
    slug.startsWith("org.openbravo") ||
    slug.startsWith("etendo/") ||
    slug.startsWith("info/")
  ) {
    // Direct mapping for static resources and other classic paths
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/${slug}`;
  } else if (slug.startsWith(SLUGS_CATEGORIES.UTILITY)) {
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/${slug}`;
  } else {
    erpUrl = `${process.env.ETENDO_CLASSIC_URL}/sws/com.etendoerp.metadata.${slug}`;
  }

  const url = new URL(requestUrl);

  if (url.search) {
    erpUrl += url.search;
  }

  return erpUrl;
}

// Helper: Get request body (preserves binary data for multipart/form-data)
async function getRequestBody(request: Request, method: string): Promise<RequestBody> {
  if (method === "GET") {
    return undefined;
  }

  const contentType = request.headers.get("Content-Type") || "";

  // For multipart/form-data, buffer the entire body to prevent ReadableStream
  // locking issues when the stream is forwarded through the Next.js proxy.
  if (contentType.includes("multipart/form-data")) {
    const buffer = await request.arrayBuffer();
    return new Uint8Array(buffer);
  }

  // For octet-stream, return the raw stream
  if (contentType.includes("application/octet-stream")) {
    return request.body || undefined;
  }

  // For other content types, read as text
  return await request.text();
}

// Helper: Get content type
function getContentType(request: Request): string {
  return request.headers.get("Content-Type") || "application/json";
}

// Helper: Fetch ERP data
async function fetchErpData({
  slug,
  method,
  userToken,
  erpUrl,
  request,
  requestBody,
  contentType,
}: {
  slug: string;
  method: string;
  userToken: string;
  erpUrl: string;
  request: Request;
  requestBody: RequestBody;
  contentType: string;
}): Promise<unknown> {
  // Route every non-GET request through the (non-cached) mutation path. Besides being
  // correct — POST/PUT/DELETE responses must never be cached — this is the only path
  // that exposes ERP response headers, letting us capture the rotating JSESSIONID and
  // keep the backend session sticky (see captureErpSessionCookie).
  if (method !== "GET" || isMutationRoute(slug, method) || isMutationUrl(erpUrl)) {
    const headers = buildErpHeaders(userToken, request, method, requestBody, contentType, slug);
    return handleMutationRequest(erpUrl, method, headers, requestBody, userToken);
  }
  const queryParams = method === "GET" ? new URL(request.url).search : "";
  // Cached requests only handle string bodies (not streams)
  const bodyString = typeof requestBody === "string" ? requestBody : "";
  return getCachedErpData(userToken, slug, method, bodyString, contentType, queryParams);
}

// Helper: Check if response is a Copilot stream
function isCopilotStream(slug: string, data: unknown): boolean {
  return slug.includes(SLUGS_CATEGORIES.COPILOT) && typeof data === "object" && data !== null && "stream" in data;
}

// Helper: Check if response is a binary file
function isBinaryFile(data: unknown): boolean {
  return typeof data === "object" && data !== null && "binaryFile" in data;
}

// Helper: Check if response is HTML content
function isHtmlContent(data: unknown): boolean {
  return typeof data === "object" && data !== null && "htmlContent" in data;
}

// Helper: Handle stream response
function handleStreamResponse(data: { stream: ReadableStream; headers: Headers }): Response {
  return new Response(data.stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

// Helper: Handle binary file response
function handleBinaryFileResponse(data: { binaryFile: Response }): Response {
  const { binaryFile } = data;
  return new Response(binaryFile.body, {
    headers: {
      "Content-Type": binaryFile.headers.get("content-type") || "application/octet-stream",
      "Content-Disposition": binaryFile.headers.get("content-disposition") || "attachment",
    },
  });
}

// Helper: Handle HTML content response (ensure UTF-8 charset)
function handleHtmlContentResponse(data: { htmlContent: Response }): Response {
  const { htmlContent } = data;
  const headers = new Headers(htmlContent.headers);

  // Strip Content-Security-Policy frame-ancestors directives that would block iframe loading.
  // The backend CSP applies to the Etendo Classic host, not the Next.js proxy host.
  const csp = headers.get("content-security-policy");
  if (csp) {
    const stripped = csp
      .split(";")
      .map((d) => d.trim())
      .filter((d) => !d.toLowerCase().startsWith("frame-ancestors"))
      .join("; ");
    if (stripped) {
      headers.set("Content-Security-Policy", stripped);
    } else {
      headers.delete("content-security-policy");
    }
  }

  // Ensure UTF-8 charset is explicitly set for HTML responses
  const contentType = headers.get("content-type") || "text/html";
  if (!contentType.includes("charset")) {
    headers.set("Content-Type", `${contentType}; charset=UTF-8`);
  }

  // Use standard status text to avoid "Parse Error: Expected HTTP/"
  const validStatusText = htmlContent.status === 200 ? "OK" : "Error";

  return new Response(htmlContent.body, {
    status: htmlContent.status,
    statusText: validStatusText,
    headers,
  });
}

// Helper: Handle unauthorized response
function unauthorizedResponse(): Response {
  return NextResponse.json({ error: "Unauthorized - Missing Bearer token" }, { status: 401 });
}

// Helper: Handle errors
async function handleError(error: unknown, params: Promise<{ slug: string[] }>): Promise<Response> {
  const resolvedParams = await params;
  console.error(`API Route /api/erp/${resolvedParams.slug.join("/")} Error:`, error);

  if (error instanceof ErpRequestError || (error instanceof Error && error.name === "ErpRequestError")) {
    const erpError = error as ErpRequestError;
    return NextResponse.json(
      {
        error: erpError.message,
        details: erpError.errorText,
        status: erpError.status,
        statusText: erpError.statusText,
      },
      { status: erpError.status, headers: buildErpErrorCodeHeaders(erpError.errorText ?? erpError.message) }
    );
  }

  const errorMessage = error instanceof Error ? error.message : "Failed to fetch ERP data";
  return NextResponse.json({ error: errorMessage }, { status: 500 });
}

export async function GET(request: Request, context: { params: Promise<{ slug: string[] }> }) {
  return withCompression(request, await handleERPRequest(request, context.params, "GET"));
}

export async function POST(request: Request, context: { params: Promise<{ slug: string[] }> }) {
  return withCompression(request, await handleERPRequest(request, context.params, "POST"));
}

export async function PUT(request: Request, context: { params: Promise<{ slug: string[] }> }) {
  return withCompression(request, await handleERPRequest(request, context.params, "PUT"));
}

export async function DELETE(request: Request, context: { params: Promise<{ slug: string[] }> }) {
  return withCompression(request, await handleERPRequest(request, context.params, "DELETE"));
}

export async function PATCH(request: Request, context: { params: Promise<{ slug: string[] }> }) {
  return withCompression(request, await handleERPRequest(request, context.params, "PATCH"));
}
