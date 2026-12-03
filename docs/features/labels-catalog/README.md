# Labels Catalog (`/meta/labels`) and Its Cache

The New UI reads the texts of the ERP (`AD_Message` and its translations) from `GET /meta/labels` and resolves
them with `getLabel` (`contexts/language.tsx`) or, inside process scripts, with `OB.I18N.getLabel`. A missing key
is shown as the key itself, so a stale catalog shows codes such as `ETMETA_NewUIHookFailed` instead of the text.

## Behaviour

A message added, edited, translated or deleted in the ERP is seen on the next page reload or login, without
clearing the browser storage, restarting Tomcat or logging out.

| Layer | Behaviour |
|---|---|
| Backend (`MetadataServlet`, `HttpCacheSupport.fingerprintLabels`) | Answers with an ETag built from the language, the last module update, and the last change and row count of `AD_Message` and of the language's `AD_Message_Trl`. `If-None-Match` that matches → `304`. The labels themselves are read fresh on every 200 (`I18NComponent.getLabels`). |
| Next.js proxy (`app/api/erp/[...slug]/route.ts`) | `meta/labels` is a revalidated route, like the window, tab and menu definitions: it skips the Data Cache and forwards `If-None-Match` and the `304`/ETag. |
| Browser HTTP cache | Revalidates the response with its ETag: an unchanged catalog costs a `304` without body. |
| api-client (`Metadata.getLabels`) | Keeps the labels of each language in memory for the page, with concurrent requests deduplicated. They are not persisted in `localStorage`; entries persisted by earlier versions are removed when the client starts. |
| Session (`hooks/useBackendLabels.ts`) | Logout forgets the labels (`Metadata.clearLabelsCache`), so the next session reads them again. |

## Decisions

- **Revalidation instead of `localStorage`.** The catalog used to be kept in `localStorage` for one hour
  (`NEXT_PUBLIC_CACHE_DURATION`), not cleared on reload or logout, so new texts were invisible for up to an hour.
  An ETag revalidation costs one small `304` per page load and is always current.
- **Messages in the ETag.** The ETag only followed module updates, so a message added without updating its module
  (from the Messages window, by SQL, while developing) kept the old ETag. The count detects deletions, which
  `max(updated)` alone misses.

## Differences with Classic

Classic builds its label bundle once per language and keeps it in memory until Tomcat restarts, unless the module
is in development. The New UI sees message changes on the next reload in every case.

## Main files

- Backend (`com.etendoerp.metadata`): `cache/HttpCacheSupport.java`, `http/MetadataServlet.java`.
- Client: `packages/api-client/src/api/metadata.ts` (`getLabels`, `clearLabelsCache`),
  `packages/MainUI/hooks/useBackendLabels.ts`, `packages/MainUI/app/api/erp/[...slug]/route.ts`.
