import { useTranslation } from "react-i18next";
import { useState } from "react";
import { TreeIllustration } from "@/features/Forest/TreeIllustration";
import { Button } from "@/ui/button";

export function Hero() {
  const { t } = useTranslation();
  const [motion, setMotion] = useState<"play" | "still">("play");

  return (
    <section id="home" tabIndex={-1} className="slide-section snap-start gap-6 px-4 sm:gap-10" aria-labelledby="forestask-title">
      <TreeIllustration className="h-40 w-40 sm:h-56 sm:w-56" motion={motion} />
      <h1 id="forestask-title" className="text-center text-3xl font-semibold md:text-5xl">
        <span lang="ja">森林の仕事</span> Forestask
      </h1>
      <p className="max-w-sm text-center">{t("landingIntro")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <a href="/demo">{t("tryDemo")}</a>
        </Button>
        <Button
          className="forest-motion-control"
          type="button"
          intent="ghost"
          onClick={() => setMotion((value) => value === "play" ? "still" : "play")}
        >
          {t(motion === "play" ? "pauseTree" : "playTree")}
        </Button>
      </div>
    </section>
  );
}
