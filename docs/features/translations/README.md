# Translations: interface texts in the database (ETC-47)

The fixed texts of the new UI (buttons, menus, messages, labels, tooltips, empty states) are stored in Etendo
Classic as `AD_MESSAGE` rows of the module `com.etendoerp.metadata`, with the English text. It works as Classic does:
the text a user sees is the message in the language of the user (`AD_MESSAGE_TRL`, which a Classic translation module
provides) and, when the language has no translation, the base message. Without a translation module every text is
in English, in Classic and in the new UI. Adding a language needs its translation module, not a change in the new UI.
The starting analysis is in [initial-analysis.md](initial-analysis.md).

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
| Texts of the session | `GET meta/labels` (Classic `I18NComponent`) answers every message in the language of the user |
| Texts of the login page | `POST /sws/com.etendoerp.metadata.meta/login-labels` with `{"language":"es_ES"}`, public. The UI calls it through `GET /api/auth/login-labels?language=` |
| Lookup in the UI | `useTranslation().t(key)` asks the backend for `ETMETA_<key>` and falls back to the English text of `en.ts` while the backend texts are not loaded. The code has no catalog in any other language |
| Search key | `toMessageKey` (`packages/MainUI/utils/messageKey.ts`): the key with dots turned into underscores, at most 60 characters; six long keys have a fixed short name |

Texts with values use the Classic style `%0`, `%1`, filled in by `formatMessage` (`packages/MainUI/utils/formatMessage.ts`).
The value goes in the right place in each language: the order of the placeholders can differ.

## Facts that are easy to miss

- **The language is the one saved for the user.** `meta/labels` ignores the `language` header and the `?language=`
  parameter and uses `ad_user.default_ad_language`. The profile panel saves it. A spec must never change it.
- **There is no Spanish in this module.** The Spanish texts of the first version were messages of their own
  (`ETMETA_ES_<key>`) and a `es.ts` catalog; both were removed so the new UI behaves like Classic: a language other
  than English shows its texts only when a Classic translation module (`AD_MESSAGE_TRL`) provides them. The names of
  the months and the days of the date pickers are not messages: they follow the language of the session through
  `Intl` (`getMonthNames`, `getWeekdayNames`).
- **Cache.** The answer of `meta/labels` is revalidated with a fingerprint made of the language and
  `max(AD_Module.updated)`. Changing only a translation row in the database does not change it: installing or
  updating a module does. The browser keeps a copy per language in `localStorage` (`etendo_metadata_labels-<lang>`).
  The Next.js proxy does not cache `meta/labels` (`isMutationRoute` in `app/api/erp/[...slug]/route.ts`); before this
  it kept the first answer of each session for ever.
- **Missing text.** If the backend has no message for a key, the English text of the TypeScript catalog is used, so a
  screen never shows a raw key. This is also what keeps the UI working if the backend is not available.

## Add or change a text

1. Add the key to `packages/ComponentLibrary/src/locales/en.ts`. Use `%0`, `%1` for values.
2. Use it with `t("section.key")` (and `formatMessage(t("section.key"), value)` for values). Never write the text in
   the markup, in an attribute or in a ternary.
3. Add an `AD_MESSAGE` row to `AD_MESSAGE.xml` (module `com.etendoerp.metadata`): `ETMETA_<key>` with the English
   text. Its id is the md5 of the search key exactly as written (`ETMETA_drawer_companyLogo`, not its uppercase form),
   with the hex digits in uppercase: `0D125CDFA4410451341D3463BABB9DAA`.
4. Add its Spanish translation (`AD_MESSAGE_TRL` row with the same id) to `com.etendoerp.metadata.translation.es_es`
   (see [Spanish translation module](#spanish-translation-module)).
5. Run `./gradlew update.database` and check the screen.

`utils/__tests__/formatMessage.test.ts` fails if a catalog key does not fit in the 60 characters of the search key.

## Add a language

Install the Classic translation module of that language: it brings the `AD_MESSAGE_TRL` rows of the messages and the
UI shows them, with no change in the code. Enable the language in Classic and select it in the profile.

## Widgets

The widgets of the home (`etmeta_widget_class`) are data of `com.etendoerp.metadata` with their title and description in
English, and the table has no translation table, so they are shown as they are, in every language.

## Inherit the translations of Classic

A text of the new UI that has no translation of its own takes the translation of a Classic message with the same base
text (ignoring case and surrounding spaces) when Classic has one in the language of the user: if Classic translates
"Save" to Spanish, Japanese or any other language, the new UI shows that. `ClassicLabelInheritance`
(`com.etendoerp.metadata`) does it in the three places that answer texts: `meta/labels` (`LabelsBuilder`), the login
texts (`LoginLabelsService`) and the toolbar buttons (`ToolbarBuilder`). Only translations that differ from the base
text count; when two Classic messages share a base text, the one with the lowest search key wins. A text with no
Classic equivalent stays as it is until a translation module for `com.etendoerp.metadata` provides it. With no
Classic translation installed nothing is inherited, so the texts stay in English.

The comparison is by text, so the base text of a UI message should use the wording Classic uses for the same thing:
Classic says "New", "Login", "User" and "Attachments", so the new UI does too (not "New Record", "Log In", "Username"
or "Attachment"). Check the Classic wording before adding a text: `select value, msgtext from ad_message where
lower(msgtext) like '%word%'`.

## Spanish translation module

The texts of the new UI that Classic does not have are translated into Spanish by the module
`com.etendoerp.metadata.translation.es_es` (its own repository): `AD_MESSAGE_TRL` rows of the `ETMETA_*` messages, in
`referencedata/translation/es_ES`. It is installed like any translation module and needs the Core Spanish translation
module for the texts Classic translates. There is no Spanish in the code of the backend or of the UI.

A text takes its translation in this order: the translation of Classic for the same base text, then the translation of
another `ETMETA_*` message with the same base text (this is how a widget title, which has no translation of its own,
takes the one of the message with the same text), and then the base text in English. The name of the product ("Etendo")
is never inherited: Classic translates it as "Mi Openbravo".

When a message is added or its base text changes, add or update its row in the module. A message without a row stays
in English.

## Texts of the table library

The grid is `material-react-table`, which brings its own English texts (button names for screen readers, sorting,
filter modes, paging). The grid passes them through `useTableLocalization`, so each one is the message
`ETMETA_table_mrt_<name>` (catalog `table.mrt`). The base text is the one of the library, except for the paging texts,
which use the wording of Classic ("First Page", "Next Page") so they inherit its translation. The ones Classic has
with the same text ("Clear sort", "Expand all", "Cancel", "Save"...) inherit it; the rest are rows of the Spanish
module.

## Toolbar buttons

The label and the tooltip of a toolbar button come from the backend, not from the catalogs of the UI.
`ToolbarBuilder` (`com.etendoerp.metadata`) answers the `name` of each button with the Classic message
`ETMETA_ToolbarButton_<ACTION>` (for example `ETMETA_ToolbarButton_NEW`) in the language of the user, read with
`Utility.messageBD` like Classic reads its texts. The name stored in `etmeta_toolbar_button` is the answer when the
message does not exist, so an installation without the message keeps its labels.

A translation module translates these messages (AD_MESSAGE_TRL) and the buttons follow, without a release of the UI.
The base text of each message is the current English name of the button. A new button needs its message in
`AD_MESSAGE.xml`.

## What is not moved

Developer-facing error messages, the definitions of the sample reports in `reports/`, font names and texts that
already arrive translated through props. Window, field and process names already come from Classic.

## Tests

- Jest: `utils/__tests__/formatMessage.test.ts`, `hooks/__tests__/useBackendLabels.test.ts`, the component tests.
- Java: `ClassicLabelInheritanceTest`, `LabelsBuilderTest`, `LoginLabelsServiceTest` and `ToolbarBuilderButtonNameTest` in `com.etendoerp.metadata`. The login endpoint
  answers the translation of the language (or the base text) under the base key, so the login page reads the same
  keys in every language.
- Playwright: `e2e/smoke/12_Session/SESfTranslationsFromBackendTest.spec.ts` answers the label requests with a text the
  application does not contain and checks it is the one shown, on the login page and on a session.

## Pending

- Other languages: a module like `com.etendoerp.metadata.translation.es_es` per language.
- The TypeScript `Language` type still lists `es_ES` for the language selector.
- The mocked recordings need `pnpm pw:record` in an environment with the QA sample data: the UI now sends
  `GET /api/auth/login-labels` when it opens logged out.
