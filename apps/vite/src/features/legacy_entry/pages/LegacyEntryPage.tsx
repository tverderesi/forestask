import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";

type EntryNotice = "account" | "admin" | "loading" | "not-found";

const messages = {
  account: ["routeAccountTitle", "routeAccountBody"],
  admin: ["routeAdminTitle", "routeAdminBody"],
  loading: ["routeLoadingTitle", "routeLoadingBody"],
  "not-found": ["routeMissingTitle", "routeMissingBody"],
} as const satisfies Record<EntryNotice, readonly [string, string]>;

export function LegacyEntryPage({ notice }: { notice: EntryNotice }) {
  const { t } = useTranslation();
  const [title, body] = messages[notice];

  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-6 py-16" aria-labelledby="entry-title">
      <h1 id="entry-title" className="text-3xl font-semibold">{t(title)}</h1>
      <p>{t(body)}</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild><a href="/">{t("routeHome")}</a></Button>
        {notice === "account" && (
          <Button asChild intent="outline"><a href="/#student-demo">{t("tryDemo")}</a></Button>
        )}
      </div>
    </main>
  );
}
