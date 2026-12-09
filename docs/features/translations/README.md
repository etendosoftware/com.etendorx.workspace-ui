# Translations: interface texts in the database (ETC-47)

The fixed texts of the new UI (buttons, menus, messages, labels, tooltips, empty states) are stored in Etendo
Classic as `AD_MESSAGE` rows with their translations in `AD_MESSAGE_TRL`, as Classic does. A translation module can
change a text or add a language without a new release of the new UI. The starting analysis is in
[initial-analysis.md](initial-analysis.md).

## How it works

```mermaid
flowchart LR
  DB[(AD_MESSAGE + AD_MESSAGE_TRL)] -->|meta/labels, language of the user| UI[t key]
  DB -->|POST meta/login-labels, no session| Login[Login page]
  UI -->|text missing in the backend| TS[TypeScript catalog]
```

| Piece | Where |
|-------|-------|
| Messages in English | `com.etendoerp.metadata`, `src-db/database/sourcedata/AD_MESSAGE.xml`, search key `ETMETA_<key>` |
| Messages in Spanish | `com.etendoerp.metadata.es_es`, a translation module (`ISTRANSLATIONMODULE=Y`, language `es_ES`) |
| Texts of the session | `GET meta/labels`, in the default language of the user |
| Texts of the login page | `POST /sws/com.etendoerp.metadata.meta/login-labels` with `{"language":"es_ES"}`, public. The UI calls it through `GET /api/auth/login-labels?language=` |
| Lookup in the UI | `useTranslation().t(key)` asks the backend for `ETMETA_<key>` first and falls back to `en.ts` / `es.ts` |
| Search key | `toMessageKey` (`packages/MainUI/utils/messageKey.ts`): `ETMETA_` + the key with dots turned into underscores, at most 60 characters; three long keys have a fixed short name |

Texts with values use the Classic style `%0`, `%1`, filled in by `formatMessage` (`packages/MainUI/utils/formatMessage.ts`).
The value goes in the right place in each language: the order of the placeholders can differ.

## Facts that are easy to miss

- **The language is the one saved for the user.** `meta/labels` ignores the `language` header and the `?language=`
  parameter and uses `ad_user.default_ad_language`. The profile panel saves it. A spec must never change it.
- **A translation module is required for Spanish.** Etendo imports `AD_MESSAGE_TRL` only from a module marked as a
  translation module. The same file placed inside `com.etendoerp.metadata` is not loaded (tested).
- **Cache.** The answer of `meta/labels` is revalidated with a fingerprint made of the language and
  `max(AD_Module.updated)`. Changing only a translation row in the database does not change it: installing or
  updating a module does. The browser keeps a copy per language in `localStorage` (`etendo_metadata_labels-<lang>`).
  The Next.js proxy does not cache `meta/labels` (`isMutationRoute` in `app/api/erp/[...slug]/route.ts`); before this
  it kept the first answer of each session for ever.
- **Missing text.** If the backend has no message for a key, the TypeScript catalog is used, so a screen never shows a
  raw key. This fallback is also what keeps the UI working if the translation module is not installed.

## Add or change a text

1. Add the key to `packages/ComponentLibrary/src/locales/en.ts` and `es.ts`. Use `%0`, `%1` for values.
2. Use it with `t("section.key")` (and `formatMessage(t("section.key"), value)` for values). Never write the text in
   the markup, in an attribute or in a ternary.
3. Add the `AD_MESSAGE` row to `AD_MESSAGE.xml` (id = md5 of the search key in uppercase, module
   `com.etendoerp.metadata`) and the Spanish row to `AD_MESSAGE_TRL_es_ES.xml` of `com.etendoerp.metadata.es_es`.
4. Run `./gradlew update.database` and check the screen in both languages.

`utils/__tests__/formatMessage.test.ts` fails if a catalog key does not fit in the 60 characters of the search key.

## Add a language

Install the translation module of that language (or load its `AD_MESSAGE_TRL` rows) and enable the language in
Classic. The UI keeps no list of languages of its own for the texts read from the backend.

## What is not moved

Developer-facing error messages, the definitions of the sample reports in `reports/`, font names and texts that
already arrive translated through props. Window, field and process names already come from Classic.

## Tests

- Jest: `utils/__tests__/formatMessage.test.ts`, `hooks/__tests__/useBackendLabels.test.ts`, the component tests.
- Java: `LoginLabelsServiceTest` in `com.etendoerp.metadata`.
- Playwright: `e2e/smoke/12_Session/SESfTranslationsFromBackendTest.spec.ts` answers the label requests with a text the
  application does not contain and checks it is the one shown, on the login page and on a session.

## Pending

- The TypeScript catalogs and the fixed `Language` type remain as the fallback.
- The mocked recordings need `pnpm pw:record` in an environment with the QA sample data: the UI now sends
  `GET /api/auth/login-labels` when it opens logged out.
- The Spanish texts written for this work (notifications and texts that existed only in English) need review.
