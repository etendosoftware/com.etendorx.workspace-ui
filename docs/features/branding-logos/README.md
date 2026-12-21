# Logos Configured in Classic (Login Page and Sidebar)

The New UI shows the logos an installation configures in Classic, without a different New UI build per customer
(ETC-122):

| Logo | Classic field | Where the New UI shows it | Fallback |
| --- | --- | --- | --- |
| Company login logo | _System Info_ → Your Company Login Image (`ad_system_info.your_company_login_image`) | Login page, card header, centered, instead of the Etendo icon and title (which stay on the left when there is no logo or it fails to load). Links to _Your Company URL_ when set | Etendo icon and title |
| IT service login logo | _System Info_ → Your IT Service Login Image (`ad_system_info.your_it_service_login_image`) | Login page, below the form, above the version. Links to _Support Contact_ when set | Nothing |
| Company menu logo | _Client Info_ → Your Company Menu Image (`ad_clientinfo.your_company_menu_image`) of the session client, else the _System Info_ one | Sidebar header, instead of the Etendo icon and title | Etendo icon and title |

## Behavior

- **Only configured logos are shown.** A logo that is not configured, or that fails to load, shows the Etendo logo.
  The failure is logged in the console (`logger.warn`), without a notice to the user.
- **Size.** Logos were loaded in Classic for other slots, so they keep a fixed height (40 px on the login page,
  36 px in the sidebar) and a proportional width (`object-contain`, never wider than the slot).
- **Dark mode.** Logos are drawn on `--ui-brand-logo-bg`: transparent in light mode and a light neutral in dark mode,
  so a dark logo stays visible.
- **Role change.** The menu logo comes with the session (`meta/session` → `companyLogo`), which the New UI reads again
  on login, page reload and role change. A role of another client shows that client's logo.
- **Cache.** Every logo is requested with its version (the update date of the image), so a changed logo shows on the
  next login without clearing the browser cache. The login logos are served with a long `Cache-Control` because
  their URL changes with the logo.
- **No flash of the Etendo logo.** While a configured menu logo loads, the sidebar keeps the slot empty.
- **Links.** As in Classic's `login.js`, a login logo opens its address in another tab. An address without a protocol
  gets the default one (as Link fields, `toOpenableLinkUrl`); an address that cannot be opened (e.g. `javascript:`)
  is dropped.

## How it works

```mermaid
sequenceDiagram
    participant L as Login page
    participant N as Next API
    participant M as com.etendoerp.metadata
    participant C as Classic
    L->>N: GET /api/auth/login-config
    N->>M: POST meta/login-config (no session)
    M-->>N: forcedLoginUrl, companyLoginLogo {version}, itServiceLoginLogo, companyUrl, supportUrl
    L->>N: GET /api/auth/login-logo?logo=company&v=…
    N->>C: GET utility/ShowImageLogo?logo=yourcompanylogin (no session)
    Note over L,C: after login
    L->>N: GET /api/erp/meta/session (token)
    N->>M: meta/session → companyLogo {id, version}
    L->>N: GET /api/erp/utility/ShowImage?id=…&nocache=version (token)
```

- **Login page.** `useLoginBranding` reads `meta/login-config` once: it applies `ForcedLoginURL` (see
  [Classic interface preferences](../classic-preferences/README.md)) and builds the logo URLs. Only the two login logos
  of _System Info_ are reachable without a session, through the dedicated route `/api/auth/login-logo`, which maps
  `company` / `itService` to Classic's `yourcompanylogin` / `youritservicelogin`. Any other value answers 404 without
  reaching the ERP, and the generic ERP proxy still answers 401 without a token, so no client logo is exposed before
  the session exists.
- **Sidebar.** `SessionBuilder` resolves the menu logo of the current client (Client Info, then System Info, as
  `Utility.getImageLogoObject`) and answers its image id and version. `useCompanyMenuLogo` loads it with the session
  token through `useAuthenticatedImageState`, the same loader of image fields.

## Decisions

- **The server says which logos exist.** Classic's `ShowImageLogo` never fails: without an image it answers a
  "yourCOMPANY" placeholder from `web/images`. The client cannot detect a missing logo from a load error, so the
  backend answers which logos are configured and their version.
- **A dedicated route for the login logos** instead of an exception in the generic proxy: the public surface is one
  closed list in one file, and the proxy that serves every other ERP request keeps its token rule untouched.
- **The menu logo is requested by image id**, not as `ShowImageLogo?logo=yourcompanymenu`: that servlet resolves the
  client from the Classic HTTP session, while the id comes from the context of the token and so follows a role change.
- **Placeholders are shown.** A clean installation has the Classic sample logos ("yourCOMPANY", "yourIT-SERVICE")
  loaded in _System Info_; the New UI shows them as Classic does. Remove them from _System Info_ to show the Etendo
  logo.
- **No colours.** Brand colours are not part of this feature: Classic takes them from its theme, and the New UI
  changes them with a module styles file that redefines the New UI variables (ETC-120).

## Configuration

In Classic, as _System Administrator_:

- _System Info_ → Your Company Login Image, Your IT Service Login Image, Your Company Menu Image (the fallback of
  every client), Your Company URL and Support Contact.
- _Client Info_ (one per client) → Your Company Menu Image.

Recommended sizes: a login logo about 200 × 55 px; a menu logo about 120 × 36 px. Transparent PNG or SVG works
best in both light and dark mode. Changes show on the next login (no cache clearing needed).

## Differences with Classic

- Classic shows the menu logo in the top bar next to a "Powered by" logo; the New UI shows it in the sidebar header,
  replacing the Etendo logo.
- Classic's "Your Company Big Image", document and report logos and the production banner are not used here: reports
  already take their logos on the server, and the banner belongs to the Debug Tools task (ETC-114).
- The favicon and the browser tab title stay Etendo's, as in Classic.

## Files

| Repository | Files |
| --- | --- |
| client | `packages/MainUI/app/api/auth/login-logo/route.ts`, `packages/MainUI/app/api/auth/login-config/route.ts` |
| client | `packages/MainUI/utils/session/loginConfig.ts`, `packages/MainUI/utils/branding/loginBranding.ts`, `packages/MainUI/hooks/useLoginBranding.ts` |
| client | `packages/MainUI/components/Branding/BrandLogo.tsx`, `packages/MainUI/components/Forms/Login/Login.tsx` |
| client | `packages/MainUI/hooks/useCompanyMenuLogo.ts`, `packages/MainUI/components/Sidebar.tsx`, `packages/ComponentLibrary/src/components/Drawer/Header/index.tsx` (`brandLogo`) |
| client | `packages/MainUI/stores/userStore.ts` (`companyLogo`), `packages/MainUI/contexts/user.tsx`, `packages/MainUI/app/styles/global.css` (`--ui-brand-logo-bg`) |
| com.etendoerp.metadata | `src/com/etendoerp/metadata/utils/BrandingLogos.java`, `service/LoginConfigService.java`, `builders/SessionBuilder.java` |

## Related documentation

- [Login and logout](../login-logout/README.md) (unauthenticated login endpoints)
- [Classic interface preferences](../classic-preferences/README.md) (`ForcedLoginURL`)
- [Translations](../translations/README.md) (texts `login.companyLogo`, `login.itServiceLogo`, `drawer.companyLogo`)
