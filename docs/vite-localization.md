# Forestask Vite localization

The menu, theme control, landing copy and animation control are available in
English, Brazilian Portuguese and Spanish. The browser-only student demo still
uses English and declares its own language. The legacy CRA app is unchanged.

The landing route renders under one React i18next provider. Catalogs live in
`apps/vite/src/translations/`. All three must have the same alphabetical keys
and compatible tags; the entry-point fixture checks that, including the existing
demo anchor and whether the tree remains paused across a language switch.

A supported saved selection wins, followed by the first supported browser
language, then English. The select updates document language and stores a
single locale preference locally when storage is available. Changing language
never changes routes, touches student data, or recreates the tree.
