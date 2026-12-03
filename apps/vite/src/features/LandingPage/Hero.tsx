import { useState } from "react";
import { TreeIllustration } from "@/features/Forest/TreeIllustration";
import { Button } from "@/ui/button";

export function Hero() {
  const [motion, setMotion] = useState<"play" | "still">("play");

  return (
    <section className="slide-section snap-start px-4" aria-labelledby="forestask-title">
      <TreeIllustration className="h-40 w-40 sm:h-56 sm:w-56" motion={motion} />
      <h1 id="forestask-title" className="text-center text-3xl font-semibold md:text-5xl">
        <span lang="ja">森林の仕事</span> Forestask
      </h1>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <a href="#student-demo">Try the student demo</a>
        </Button>
        <Button
          className="forest-motion-control"
          type="button"
          intent="ghost"
          onClick={() => setMotion((value) => value === "play" ? "still" : "play")}
        >
          {motion === "play" ? "Pause tree animation" : "Play tree animation"}
        </Button>
      </div>
    </section>
  );
}
