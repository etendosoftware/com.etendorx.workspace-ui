# Translations: interface texts in the database (ETC-47)

The fixed texts of the new UI (buttons, menus, messages, labels, tooltips, empty states) are stored in Etendo
Classic as `AD_MESSAGE` rows of the module `com.etendoerp.metadata`: one message per text in English and one per text
in each other language. Adding a language needs its messages, not a change in the new UI. The starting analysis is in
[initial-analysis.md](initial-analysis.md).

## How it works

```mermaid
flowchart LR
  DB[(AD_MESSAGE)] -->|meta/labels| UI[t key]
  DB -->|POST meta/login-labels, no session| Login[Login page]
  UI -->|text missing in the backend| TS[TypeScript catalog]
```

| Piece | Where |
|-------|-------|
| Messages in English | `com.etendoerp.metadata`, `src-db/database/sourcedata/AD_MESSAGE.xml`, search key `ETMETA_<key>` |
| Messages in Spanish | The same file, search key `ETMETA_ES_<key>` (the language code goes after the prefix: `ETMETA_FR_<key>` for French) |
| Texts of the session | `GET meta/labels` answers every message; the UI chooses by the language of the user |
| Texts of the login page | `POST /sws/com.etendoerp.metadata.meta/login-labels` with `{"language":"es_ES"}`, public. The UI calls it through `GET /api/auth/login-labels?language=` |
| Lookup in the UI | `useTranslation().t(key)` asks the backend for the message of the language (`ETMETA_ES_<key>`), then for the base one (`ETMETA_<key>`), then falls back to `en.ts` / `es.ts` |
| Search key | `toMessageKey` and `toLocalizedMessageKey` (`packages/MainUI/utils/messageKey.ts`): the key with dots turned into underscores, at most 60 characters in every language; six long keys have a fixed short name |

Texts with values use the Classic style `%0`, `%1`, filled in by `formatMessage` (`packages/MainUI/utils/formatMessage.ts`).
The value goes in the right place in each language: the order of the placeholders can differ.

## Facts that are easy to miss

- **The language is the one saved for the user.** `meta/labels` ignores the `language` header and the `?language=`
  parameter and uses `ad_user.default_ad_language`. The profile panel saves it. A spec must never change it.
- **The Spanish texts are messages, not Classic translations.** Etendo imports `AD_MESSAGE_TRL` only from a module
  marked as a translation module, and the table has no module column, so a translation file placed inside
  `com.etendoerp.metadata` is not loaded (tested). With two languages and no need to work as Classic, each language
  has its own messages in `metadata`. A Classic translation module still works for the base messages: `meta/labels`
  answers its translation, and the message of the language, when there is one, has priority.
- **Cache.** The answer of `meta/labels` is revalidated with a fingerprint made of the language and
  `max(AD_Module.updated)`. Changing only a translation row in the database does not change it: installing or
  updating a module does. The browser keeps a copy per language in `localStorage` (`etendo_metadata_labels-<lang>`).
  The Next.js proxy does not cache `meta/labels` (`isMutationRoute` in `app/api/erp/[...slug]/route.ts`); before this
  it kept the first answer of each session for ever.
- **Missing text.** If the backend has no message for a key, the TypeScript catalog is used, so a screen never shows a
  raw key. This fallback is also what keeps the UI working if the backend has no message for the key.

## Add or change a text

1. Add the key to `packages/ComponentLibrary/src/locales/en.ts` and `es.ts`. Use `%0`, `%1` for values.
2. Use it with `t("section.key")` (and `formatMessage(t("section.key"), value)` for values). Never write the text in
   the markup, in an attribute or in a ternary.
3. Add two `AD_MESSAGE` rows to `AD_MESSAGE.xml` (id = md5 of the search key in uppercase, module
   `com.etendoerp.metadata`): `ETMETA_<key>` with the English text and `ETMETA_ES_<key>` with the Spanish one.
4. Run `./gradlew update.database` and check the screen in both languages.

`utils/__tests__/formatMessage.test.ts` fails if a catalog key does not fit in the 60 characters of the search key.

## Add a language

Add the messages `ETMETA_<CODE>_<key>` of that language (`CODE` is the language code in upper case, `FR` for `fr_FR`)
and enable the language in Classic. The lookup of the texts does not change; the typed `Language` of the code still
lists the languages of the catalogs, which are the fallback.

## Widgets

The widgets of the home (`etmeta_widget_class`) are data of `com.etendoerp.metadata` with a title and a description in
English, and the table has no translation table. Their text in another language is a message of the module named after
the English title in camel case: `ETMETA_ES_widget_title_myFavorites` and `ETMETA_ES_widget_description_myFavorites`
(`toWidgetMessageKey`, `useWidgetText`). A widget without message, such as one a user created, shows its own text.
A new widget class needs its messages for each language.

## What is not moved

Developer-facing error messages, the definitions of the sample reports in `reports/`, font names and texts that
already arrive translated through props. Window, field and process names already come from Classic.

## Tests

- Jest: `utils/__tests__/formatMessage.test.ts`, `hooks/__tests__/useBackendLabels.test.ts`, the component tests.
- Java: `LoginLabelsServiceTest` in `com.etendoerp.metadata`. The login endpoint answers the message of the language
  under the base key, so the login page reads the same keys in every language.
- Playwright: `e2e/smoke/12_Session/SESfTranslationsFromBackendTest.spec.ts` answers the label requests with a text the
  application does not contain and checks it is the one shown, on the login page and on a session.

## Pending

- The ticket asks for a Spanish translation module that works like the Classic ones. This work stores the Spanish
  texts as messages of `com.etendoerp.metadata` instead, because a module in its own repository was not wanted; the
  decision has to be confirmed with the committee.
- The TypeScript catalogs and the fixed `Language` type remain as the fallback.
- The mocked recordings need `pnpm pw:record` in an environment with the QA sample data: the UI now sends
  `GET /api/auth/login-labels` when it opens logged out.
- The Spanish texts written for this work (notifications and texts that existed only in English) need review.
