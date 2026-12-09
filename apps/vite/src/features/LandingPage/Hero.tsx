import { useTranslation } from "react-i18next";
import { useState } from "react";
import { TreeIllustration } from "@/features/Forest/TreeIllustration";
import { Button } from "@/ui/button";

export function Hero() {
  const { t } = useTranslation();
  const [motion, setMotion] = useState<"play" | "still">("play");

  return (
    <section id="home" tabIndex={-1} className="slide-section snap-start px-4" aria-labelledby="forestask-title">
      <TreeIllustration className="h-40 w-40 sm:h-56 sm:w-56" motion={motion} />
      <h1 id="forestask-title" className="text-center text-3xl font-semibold md:text-5xl">
        <span lang="ja">森林の仕事</span> Forestask
      </h1>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <a href="#student-demo">{t("tryDemo")}</a>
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
