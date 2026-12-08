export const localeNames = {
  en: "English",
  "pt-BR": "Português (Brasil)",
  es: "Español",
} as const;

export type Locale = keyof typeof localeNames;
export const locales = Object.keys(localeNames) as Locale[];
export const localeStorageKey = "forestask.locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && locales.some((locale) => locale === value);
}

export function chooseLocale(saved: unknown, browserLanguages: readonly string[]): Locale {
  if (isLocale(saved)) return saved;
  for (const language of browserLanguages) {
    const primary = language.toLowerCase().split("-")[0];
    if (primary === "pt") return "pt-BR";
    if (primary === "es" || primary === "en") return primary;
  }
  return "en";
}

export function getInitialLocale(): Locale {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(localeStorageKey);
  } catch {
    // A blocked storage preference does not prevent rendering the page.
  }
  return chooseLocale(saved, navigator.languages?.length ? navigator.languages : [navigator.language]);
}

export function saveLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(localeStorageKey, locale);
  } catch {
    // The language still works until this page reloads.
  }
}
