import { createInstance } from "i18next";
import { useEffect, useState, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import en from "@/translations/en.json";
import es from "@/translations/es.json";
import ptBR from "@/translations/pt-BR.json";
import { getInitialLocale, isLocale, locales } from "./locale";

const resources = { en: { translation: en }, es: { translation: es }, "pt-BR": { translation: ptBR } };

export function LocalizationProvider({ children }: { children: ReactNode }) {
  const [i18n] = useState(() => {
    const instance = createInstance();
    void instance.init({
      lng: getInitialLocale(),
      fallbackLng: "en",
      supportedLngs: locales,
      load: "currentOnly",
      resources,
      initImmediate: false,
      interpolation: { escapeValue: false },
      showSupportNotice: false,
    });
    return instance;
  });

  useEffect(() => {
    const prior = document.documentElement.lang;
    const setLang = (language: string) => {
      document.documentElement.lang = isLocale(language) ? language : "en";
    };
    setLang(i18n.resolvedLanguage ?? i18n.language);
    i18n.on("languageChanged", setLang);
    return () => {
      i18n.off("languageChanged", setLang);
      document.documentElement.lang = prior;
    };
  }, [i18n]);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
