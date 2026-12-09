import { Hero } from "@/features/LandingPage/Hero";
import { About } from "@/features/LandingPage/About";
import { History } from "@/features/LandingPage/History";

export const LandingPage = () => {
  return (
    <main className="h-screen overflow-y-scroll snap-proximity snap-y">
      <Hero />
      <About />
      <History />
    </main>
  );
};
