# Translations: initial analysis of the interface texts (ETC-47)

## Summary

The fixed texts of the New UI live in two TypeScript files and are resolved on the client. Classic keeps its texts in
the database (`AD_MESSAGE` and `AD_MESSAGE_TRL`), which is what lets translation modules change a text or add a
language. The New UI already has half of the way to read those texts from the backend (`meta/labels`). This document
records what exists today, what was measured, a proposed design and the open decisions.

All numbers below were measured on `main` at the time of writing, with scripts over the source. They are counts of
what the code contains, not estimates, except where marked as an approximation.

## Where the texts are today

| Item | Finding |
|------|---------|
| Catalogs | `packages/ComponentLibrary/src/locales/en.ts` and `es.ts`, one nested object per language, about 1100 lines each |
| Supported languages | Fixed in code: `type Language = "en_US" \| "es_ES"` (`locales/types.ts`) and the `translations` map (`locales/index.ts`) |
| Lookup | `useTranslation` (hook) and `utils/language.ts` (`t`), by dotted key, with the key itself as fallback |
| Language of the UI | `LanguageProvider` (`contexts/language.tsx`), kept in `localStorage` under `language` |
| Typing | Keys are checked at compile time (`NestedKeyOf` over the catalogs) |

## What was measured

| Measure | Value |
|---------|-------|
| Texts in English / Spanish | 764 / 761 (the ticket says about 690) |
| Largest groups | forms 68, table 46, dashboard 46, common 42, errors 41, image 41, configuration 40, navigation 39, advancedFilters 34, formPersonalization 34, login 33 |
| Keys found literally in the source | 609 of 764 |
| Calls with a template key, `t(\`...\`)` | 74 (their keys cannot be found by a plain search) |
| Texts with values inside | 23 use `{{name}}` (counted by lines, as some texts are split in two lines) and 3 use `%0`: two placeholder styles |
| Longest key | 59 characters (the search key of an `AD_MESSAGE` allows 60) |
| Same text in both languages | 5 (for example `common.etendo`, `grid.alt.logo`): most are names that should not change |
| Present in English only | `plural_suffix` and the `info` texts of five configuration entries |
| Present in Spanish only | four keys of `navigation.notificationModal` |

The 155 keys not found literally are a mix of keys built at run time and keys that are not used. Which is which
needs a review during the migration (the review step of the ticket); the count alone does not say they are dead.

## Texts that are not in the catalogs

A scan of `.tsx` files for texts written in the markup (attributes such as `aria-label`, `placeholder`, `title`,
`alt`, `tooltip`, and plain text between tags) found about 157 candidates in 67 files. This is an approximation:
it includes a few false positives, and it does not see texts written inside strings passed to a function.
Examples that explain the mixed languages of the ticket:

- `components/window/TabButton.tsx`: `title="Cerrar ventana"`, in Spanish for every session.
- `ComponentLibrary/.../AdvancedFiltersModal/index.tsx`: `aria-label="Eliminar"`, in Spanish for every session.
- `mocks/navigation.mocks.tsx`: `label: "Perfil"` and `label: "Contraseña"`, the profile panel entries of the ticket.
- `EmailSendModal.tsx` (13 candidates), `useTableData.tsx` (8), `AttributeSetInstanceModal.tsx` (7).

## What already exists to read texts from the backend

- `GET meta/labels` (module `com.etendoerp.metadata`, `LabelsBuilder`) answers a flat `key: text` object. It reads
  `I18NComponent.getLabels()` of the Classic kernel: every `AD_MESSAGE` whose module is not the core one (or is
  marked `includeInI18N = 'Y'`), with the `AD_MESSAGE_TRL` text of the language of the session.
- The New UI loads it per language and session (`Metadata.getLabels`, `useBackendLabels`) and exposes
  `getLabel(key)` through the language context. Today only the migrated process scripts use it
  (`OB.I18N.getLabel`).
- `GetLabelActionHandler` answers one message, for texts that are not in that catalog (`loadServerLabel`).

So a text added as an `AD_MESSAGE` of a module, with its Spanish translation, already reaches the browser. What is
missing is that the interface itself reads from there.

## Proposed design

1. **The texts go in `com.etendoerp.metadata`** (decided), the module that already serves `meta/labels` and already
   holds 23 interface messages with the `ETMETA` prefix (for example `ETMETA_Delete`, `ETMETA_Find`). One
   `AD_MESSAGE` per text, with the English text as the message. The search key is the module prefix and the current key
   with its dots turned into underscores: `login.logoutRedirect` becomes `ETMETA_login_logoutRedirect`. The search key
   has at most 60 characters: three keys go over with the prefix and need a shorter name
   (`processModal.gridToolbar.openLegacyReport.popupBlockedTitle`, `...openLegacyReport.openManually` and
   `processModal.middlewareToken.errors.unreadableResponse`).
   The module is another repository (`etendosoftware/com.etendoerp.metadata`), so this work also needs a branch and a
   pull request there, named like the one of this task.
2. **Spanish as a translation module**, as the Classic ones: its `AD_MESSAGE_TRL` rows for `es_ES`. English is the
   base text. A new language is then a module (or a data load plus enabling the language), with no change in the UI.
3. **The UI resolves a text from the backend first.** During the migration `t(key)` looks in the backend catalog and
   falls back to the current TypeScript catalogs, so each group of texts can move and be checked on its own. At the
   end the two catalogs and the fixed `Language` type are removed.
4. **The list of languages comes from the backend**, as the languages enabled in Classic, instead of the fixed type.
5. **The login page needs its own path.** `meta/labels` reads the language from the session of the user: without a
   token it answers 401 (checked on `/sws/com.etendoerp.metadata.meta/labels`). The login texts (33 today) need an
   endpoint that answers without a session, for a given language, limited to those messages. It goes in
   `com.etendoerp.metadata` (decided), next to `meta/labels`.
6. **Texts with values use the Classic style** (decided): positional `%0`, `%1`, ... as in `AD_MESSAGE`, which
   `OB.I18N.getLabel` already replaces. The 23 texts that use `{{name}}` are converted, and the code that fills them
   passes the values by position.
7. **Tests**: a unit check that every key used in the code exists in the catalog (it replaces the compile time
   check that the typed catalogs give today), and Playwright specs that open the main screens in Spanish and in
   English and look for texts of the other language.

## Risks

- **Texts before the catalog arrives.** The catalog is loaded after login; the screens must not flash keys or the
  fallback text while it loads.
- **Loss of the compile time key check.** Without the typed catalogs a wrong key shows the key on screen. The unit
  check above is the replacement, and it has to also understand the 74 template keys.
- **Size and cache.** `meta/labels` answers the texts of every module with messages, and the server caches it per
  language. On the development installation it answers about 82 KB for the `en_US` session of `admin`. About 760
  more texts grow it; its new size and the cache refresh when a module is installed have to be checked.
- **Spanish and English reviewed against Classic.** The ticket asks for the terms Classic uses. Several texts have no
  Classic equivalent; they need a decision case by case.

## Open decisions

1. ~~Name of the module and prefix of the search keys~~: decided, `com.etendoerp.metadata` with `ETMETA`.
2. ~~Placeholder style~~: decided, the Classic `%0`.
3. ~~Where the login endpoint lives~~: decided, in `com.etendoerp.metadata`.
4. Whether the texts without Classic equivalent keep their current wording.

## Proposed order of work

| Step | Work |
|------|------|
| 1 | ~~Decide the open points above (this document)~~ done, see [README](README.md) |
| 2 | ~~Add the 764 texts (English) to `com.etendoerp.metadata` and the Spanish translation module~~ done |
| 3 | ~~Make `t` read the backend first, with the TypeScript fallback, and the key check~~ done |
| 4 | ~~Move group by group, replacing the texts written in the markup, and check each group in both languages~~ done |
| 5 | ~~Login endpoint and the login texts~~ done |
| 6 | Remove the TypeScript catalogs and the fixed language type |
| 7 | Playwright specs and the user documentation |

This analysis is the starting point. What was built, how it works and how to add a text are in [README.md](README.md).
