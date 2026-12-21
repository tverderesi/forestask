import { useTranslation } from "react-i18next";
import { isLocale, localeNames, locales, saveLocale } from "@/config/translation/locale";
import { Select } from "@/ui/select";

export function LanguageChoice() {
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.resolvedLanguage) ? i18n.resolvedLanguage : "en";
  return (
    <Select
      aria-label={t("language")}
      className="min-w-0 w-[6.75rem] bg-base-100 text-base-content sm:w-auto"
      dimension="xs"
      value={locale}
      onChange={(event) => {
        const next = event.currentTarget.value;
        if (!isLocale(next)) return;
        void i18n.changeLanguage(next).then(() => saveLocale(next));
      }}
    >
      {locales.map((language) => (
        <option key={language} lang={language} value={language}>{localeNames[language]}</option>
      ))}
    </Select>
  );
}
