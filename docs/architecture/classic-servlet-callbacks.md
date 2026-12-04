# Classic servlet callbacks (`redirect_url`) with the New UI

## Summary

Classic servlets such as `AisConnectionCallback` (`/aisConnectionCallback`, PSD2 / Salt Edge) are **backend
endpoints**. They are not part of the New UI and the New UI does not proxy them. An external service (a bank, a
middleware) that redirects the browser to such a servlet must be pointed at the **Etendo Classic (Tomcat) host**, not
at the New UI host.

## Why the New UI host cannot serve them

| Request | Result | Reason |
|---------|--------|--------|
| `http://<backend>/etendo/aisConnectionCallback` | served by the servlet | Tomcat maps the servlet |
| `http://<ui-host>/aisConnectionCallback` | 404 | Next.js has no page or rewrite for it (`next.config.ts` defines no rewrites) |
| `http://<ui-host>/api/erp/aisConnectionCallback` | 401 / not forwarded | `/api/erp/[...slug]` only forwards to `/sws/com.etendoerp.metadata.<slug>` and to the `utility`, `attachments`, `notes`, `kernel` and `copilot` prefixes, and requires the New UI session |

A callback arrives from a third party. It has no New UI session (no bearer token), so a passthrough through
`/api/erp` would not authenticate, and an unauthenticated public passthrough would open the backend to anyone.
That is why the supported approach is to keep the callback on the backend.

## Supported configuration

Use the backend URL as `redirect_url`:

```
<scheme>://<backend-host>[:<port>]/<context>/aisConnectionCallback
```

- Local development: `http://localhost:8080/etendo/aisConnectionCallback` (not `http://localhost:3000/...`).
- Same host in production (reverse proxy in front of both): publish the servlet path to the backend in the proxy.
  Example (nginx): `location /etendo/ { proxy_pass http://tomcat:8080/etendo/; }`
- Different hosts: use the backend host. The servlet does not need the New UI to be running.

The servlet redirects the browser to `BankAuthSuccessPage.html` / the error page of the backend context. Those pages are
static and need no New UI session, so the redirect works the same as in Classic.

## Verified behaviour of `AisConnectionCallback`

Run against Etendo Classic with the Bank Integration module (`com.etendoerp.psd2.bank.integration` 2.0.0):

| Request | Result |
|---------|--------|
| `GET /etendo/aisConnectionCallback`, browser with a Classic session | Redirect to `BankAuthSuccessPage.html` with the success title and message |
| `GET /etendo/aisConnectionCallback?financialAccountId=<unknown>&connection_id=1`, with a Classic session | Redirect to `BankAuthSuccessPage.html` with `title=Error` and `Financial Account not found: <id>` |
| `GET /etendo/aisConnectionCallback`, **no Classic session** (no `JSESSIONID` for the context) | HTTP 500: `NullPointerException`, `OBContext.getOBContext()` is null in `getResponseBody` (language lookup) |

The servlet extends `HttpBaseServlet`, so it does not demand a login, but its redirect builder reads the language from
`OBContext`. The callback therefore only works in a browser that already holds a Classic session for the same context
(the one used in Classic to start the bank connection). A browser that only used the New UI has a token, not a Classic
session. `/meta/legacy/redirect?location=…&token=…` (what the New UI uses to open a legacy window) does start a Classic
session from the token. Verified with `com.etendoerp.metadata` 1.4.1 installed:

| Step | Result |
|------|--------|
| `GET /etendo/aisConnectionCallback`, no session | HTTP 500 |
| `GET /etendo/meta/legacy/redirect?location=/aisConnectionCallback&token=<JWT>` | HTTP 200, sets `JSESSIONID` |
| `GET /etendo/aisConnectionCallback` with that `JSESSIONID` | 302 to `BankAuthSuccessPage.html` (success title) |
| Same, with an unknown `financialAccountId` | 302 to `BankAuthSuccessPage.html` with `title=Error` |

Consequence for the integration: start the connection from a browser where the Classic session exists, or open a legacy
window first (the New UI does this through `/meta/legacy/redirect`). Making the servlet work with no session needs a change in the module (fall back to a default language
when `OBContext` is null); it is not a New UI change.

## Checklist for an integration

1. Set `redirect_url` to the backend URL above, for the environment in use.
2. Open it in a browser: the servlet must answer (a redirect to the success or error page), not a 404.
3. Do not add the servlet path to the New UI proxy.

## Not supported (and why)

A public route in the Next.js app that forwards to the backend servlet. It would need a whitelist per servlet and a
review of what each servlet allows without a session. Open a separate ticket if an integration cannot reach the backend
host directly.
