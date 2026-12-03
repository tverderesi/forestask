import { Hero } from "@/features/LandingPage/Hero";
import { About } from "@/features/LandingPage/About";
import { History } from "@/features/LandingPage/History";
import { StudentDemo } from "@/features/StudentDemo";

export const LandingPage = () => {
  return (
    <div className="h-screen overflow-y-scroll snap-proximity snap-y">
      <Hero />
      <StudentDemo />
      <About />
      <History />
    </div>
  );
};
