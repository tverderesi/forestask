import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";

const links = [
  { href: "#home", label: "landingMenuHome" },
  { href: "/demo", label: "landingMenuDemo" },
  { href: "#about", label: "landingMenuAbout" },
  { href: "#benefits", label: "landingMenuBenefits" },
  { href: "#history", label: "landingMenuHistory" },
] as const;

export function LandingMenu({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const historyChanged = () => setOpen(false);
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("popstate", historyChanged);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("popstate", historyChanged);
    };
  }, [open]);

  return (
    <div ref={root} className="flex justify-end" onKeyDown={(event) => {
      if (event.key === "Escape" && open && !event.defaultPrevented) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <Button
        ref={trigger}
        type="button"
        intent="ghost"
        className="min-h-11 text-neutral-content xl:hidden"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">{open ? "×" : "☰"}</span>
        {t("landingMenu")}
      </Button>
      <div id={menuId} className={
        `${open ? "flex" : "hidden"} absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] flex-col overflow-auto bg-neutral px-4 py-3 text-neutral-content shadow xl:static xl:flex xl:flex-row xl:items-center xl:gap-3 xl:max-h-none xl:overflow-visible xl:bg-transparent xl:p-0 xl:shadow-none`
      }>
        <ul className="mb-3 grid gap-1 xl:mb-0 xl:flex xl:items-center">
          {links.map(({ href, label }) => (
            <li key={label}>
              <a
                className="btn btn-ghost min-h-11 w-full justify-start xl:w-auto xl:whitespace-nowrap xl:px-2"
                href={href}
                onClick={() => {
                  if (href.startsWith("#")) {
                    document.getElementById(href.slice(1))?.focus({ preventScroll: true });
                  }
                  setOpen(false);
                }}
              >{t(label)}</a>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">{children}</div>
      </div>
    </div>
  );
}
