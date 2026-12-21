# Regional formatting of dates, times and numbers

One rule for every date, time and number of the new UI, in display and in input (ETC-48).

## The rule

| Aspect | Decided by | Spanish (Spain) browser | English (US) browser |
|---|---|---|---|
| Date | Regional settings of the browser | `13/10/2026` | `10/13/2026` |
| Date and time | Regional settings of the browser | `13/10/2026 14:30` | `10/13/2026 2:30 PM` |
| Decimal and grouping symbols | Regional settings of the browser | `203.997,96` | `203,997.96` |
| Number of decimals of each kind of number | Installation configuration, as in Classic | Amounts 2, quantities up to 3, general quantities and numbers up to 6 | Same |
| Fallback | Installation format (`en-US`, `#,##0.00`), as in Classic | | |

The language of the session only chooses the texts. It does not take part in any format.

## Where it lives

- `packages/MainUI/utils/regionalFormat.ts`: `getRegionalLocale()` (the first locale of `navigator.languages` the
  runtime knows, else the installation format), the decimal and grouping symbols, `getDecimalsByReference()` and
  `setInstallationMasks()`.
- `formatNumber(value, reference, valueFormat)` in `utils/index.ts`: every number shown in a grid cell, a form field
  or a read-only value.
- `NumericSelector`, `QuantitySelector` and `NumericCellEditor`: the decimal symbol the user types is the regional one.
- `createFormat()` (`OB.Format` of the process scripts) and the numeric filter format read the same symbols.
- Dates: `formatClassicDate` / `formatBrowserDate` (browser locale, `dd/mm/yyyy` order of the browser). Read-only
  cells of process grids use it for plain dates (`2021-07-30`) as well as ISO date times.
- General Quantity columns (reference `800019`, for example the rates of Conversion Rates) are numeric columns.

## Number of decimals

Classic keeps them in `Format.xml` of the installation (`euro` and `price` `#,##0.00`, `qty` `#,##0.###`,
`generalQty` `#,##0.######`). `GET /meta/formats` of `com.etendoerp.metadata` sends the masks the session of the user
holds (`amount`, `price`, `integer`, `quantity`, `generalQuantity`); `LanguageProvider` loads them once per login
(`Metadata.getFormats()`) and `setInstallationMasks()` keeps their decimals. A kind the server does not send, or a
backend without the endpoint, keeps the default of Classic, written in `getDecimalsByReference()`. A column with its
own `valueFormat` pattern keeps it.

## Out of scope

Printed documents and Classic reports, record titles built by the server (`1000353 - 13-10-2026 - 203997.96`), and
the language of the date and time pickers.

## Pending

- `GET /meta/formats` needs the Java build and a Tomcat restart. Change a mask in `Format.xml` to see the interface
  follow it.
- The mocked recordings need `pnpm pw:record`: the UI now asks `GET /api/erp/meta/formats` after the login.
- User guide (docs.etendo.software › UI Improvements › Regional Date Formatting): add that numbers follow the
  regional settings too, that the decimals come from the installation, and the fallback.

## Dates follow the installation, as in Classic

The date and the date and time patterns come from the installation, not from the browser:
`dateFormat.java` and `dateTimeFormat.java` of `Openbravo.properties` (for example `dd-MM-yyyy` and
`dd-MM-yyyy HH:mm:ss`). `GET /meta/formats` sends them as `dateFormat` and `dateTimeFormat` next to the number masks,
and `LanguageProvider` hands them to `setInstallationDatePatterns` once per login. With a pattern set, `dateFormatter`
formats the dates with it, builds the hint of a date field from it (`dd-mm-yyyy`) and takes the order a typed date is
read in (`dmy`, `mdy` or `ymd`) from it. Without one (an older backend, or an error) the regional settings of the
browser apply, as before.

The order and symbols of the numbers still follow the regional settings of the browser. Classic takes them from
`Format.xml` instead.

## Date and time pickers (ETC-46)

The browser draws its own date, date-time and time controls in the language of the browser, so month and day names,
buttons and the order of the parts did not follow the session. Every field now uses the application's own picker:

- `DateTimePicker` (`ComponentLibrary/src/components/DateTimePicker`): calendar and/or clock popup, in three modes
  (`date`, `datetime`, `time`). Month and day names come from `getMonthNames` / `getWeekdayNames`, which follow the
  language of the session set with `setSessionLocale` (`LanguageProvider`), not the browser's.
- `DatePickerInput`: text field plus the picker, for places outside the form (advanced filters).
- The text field of each control is written and typed in the installation's pattern (`dateFormat.java` /
  `dateTimeFormat.java`, see above); an invalid text shows `dateModal.invalidDate` from the application, not a browser
  bubble. `utils/date/typedDateTime.ts` parses and formats the typed text.
- Keyboard: type the value, `Alt+ArrowDown` opens the picker, arrows move between days, `Escape` closes it and gives the
  focus back to the field.
- Where it is used: form date, date-time and time fields (which also serve the process parameters), the cells of the
  grid while editing, advanced filters and the date parameters of reports. The range calendar of the grid filters uses
  the same names.
- Limits that stay: the file selection dialog of the operating system, Copilot answers and the "What's new" banner.
