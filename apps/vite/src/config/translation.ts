import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import en from "../translations/en.json";
import pt from "../translations/pt-BR.json";
import es from "../translations/es.json";

export const locales = { en: "English", "pt-BR": "Português (Brasil)", es: "Español" } as const;
const languageKey = "forestask.language";
function startupLanguage() {
  let saved: string | null = null;
  try { saved = localStorage.getItem(languageKey); } catch { /* optional browser storage */ }
  if (saved && Object.prototype.hasOwnProperty.call(locales, saved)) return saved;
  const browser = navigator.language.toLowerCase();
  return browser.startsWith("pt") ? "pt-BR" : browser.startsWith("es") ? "es" : "en";
}

export const translationReady = i18next.use(initReactI18next).init({
  lng: startupLanguage(), fallbackLng: "en", interpolation: { escapeValue: false },
  resources: { en: { translation: en }, "pt-BR": { translation: pt }, es: { translation: es } },
});
i18next.on("languageChanged", (language) => {
  document.documentElement.lang = language;
  try { localStorage.setItem(languageKey, language); } catch { /* optional browser storage */ }
});
