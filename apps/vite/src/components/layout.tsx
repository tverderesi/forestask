import { useTranslation } from "react-i18next";
import { LandingMenu } from "@/features/landing_menu";
import { LanguageChoice } from "./language-choice";
import { cn } from "@/lib/utils";
import { HTMLAttributes, ReactNode } from "react";
import { Navbar, NavbarStart, NavbarEnd } from "@/ui/navbar";
import { useTheme, ThemeChanger } from "@/ui/theme-changer";
export const BaseLayout = ({
  children,
  className,
  showLandingMenu = false,
}: {
  children: ReactNode | ReactNode[];
  className?: HTMLAttributes<HTMLDivElement>["className"];
  showLandingMenu?: boolean;
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const displayControls = <>
    <LanguageChoice />
    <ThemeChanger dimension="xs" aria-label={t("theme")} placeholder={t("theme")} className="max-w-[4.75rem] bg-base-100 text-base-content sm:max-w-none" />
  </>;

  return (
    <div
      className={cn("w-screen h-screen overflow-y-scroll", className)}
      data-theme={theme}
    >
      <Navbar className="backdrop-blur-lg">
        <NavbarStart className="w-auto shrink-0">
          <p className="font-semibold text-neutral-content text-xl">
            Forestask
          </p>
        </NavbarStart>
        <NavbarEnd className="min-w-0 flex-1 gap-1 sm:gap-2">
          {showLandingMenu ? <LandingMenu>{displayControls}</LandingMenu> : displayControls}
        </NavbarEnd>
      </Navbar>
      {children}
    </div>
  );
};
