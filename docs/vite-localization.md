# Forestask Vite localization

The Vite landing page, navigation and browser-only student demo are available
in English, Brazilian Portuguese and Spanish. The legacy CRA app is unchanged.

The Vite route renders under one React i18next provider. Catalogs live in
`apps/vite/src/translations/`. All three must have the same alphabetical keys,
interpolation tokens and compatible markup. The entry-point fixture checks the
catalogs, the existing demo anchor, and tree pause state across a language switch.

A supported saved selection wins, followed by the first supported browser
language, then English. The select updates document language and stores a
single locale preference locally when storage is available. Changing language
never changes routes, rewrites assignment records, or recreates the demo.

Task titles and subjects, including sample records, are displayed as stored.
Deadlines remain ISO calendar days in storage, date inputs, and time-element
attributes. The UI formats those dates by locale without shifting the calendar
day across time zones. Filters, XP, and tree slots keep their underlying values
when their labels change. Status messages and undo controls use the active language.
