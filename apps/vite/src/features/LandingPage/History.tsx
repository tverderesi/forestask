import { Trans, useTranslation } from "react-i18next";

export const History = () => {
  const { t } = useTranslation();
  return (
    <section id="history" tabIndex={-1} className="slide-section justify-start w-full px-16 snap-center">
      <p className="prose text-lg text-justify">
        <Trans
          i18nKey="historyFirstLight"
          components={{
            brand: <strong className="text-primary" />,
            originLink: <a href="https://allecosta.github.io/florestarefa/" />,
          }}
        />
      </p>
      <p className="prose text-lg text-justify">
        <Trans
          i18nKey="historyTeaching"
          components={{ cozyLink: <a href="https://en.wikipedia.org/wiki/Cozy_game" /> }}
        />
      </p>
      <p className="prose text-lg text-justify">{t("historyAttachment")}</p>
    </section>
  );
};
