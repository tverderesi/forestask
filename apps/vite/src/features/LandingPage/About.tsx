import { Trans } from "react-i18next";

export const About = () => {
  return (
    <section id="about" tabIndex={-1} className="slide-section justify-start w-full px-16 snap-center">
      <p className="prose text-lg text-justify">
        <Trans
          i18nKey="about"
          components={{
            brand: <strong className="text-primary" />,
            japanese: <span lang="ja" />,
            romanized: <em />,
            animalCrossing: <em />,
            stardewValley: <em />,
          }}
        />
      </p>
    </section>
  );
};
