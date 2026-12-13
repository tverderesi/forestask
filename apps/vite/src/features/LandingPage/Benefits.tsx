import { useTranslation } from "react-i18next";

export function Benefits() {
  const { t } = useTranslation();
  return (
    <section id="benefits" tabIndex={-1} aria-labelledby="benefits-title" className="mx-auto w-full max-w-5xl snap-start px-4 py-16 sm:px-8">
      <h2 id="benefits-title" className="mb-6 text-3xl font-bold">{t("landingBenefitsTitle")}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <article className="rounded-2xl bg-base-200 p-5">
          <h3 className="mb-3 text-xl font-semibold">{t("landingBenefitsStudent")}</h3>
          <ul className="list-disc space-y-2 pl-5">
            <li>{t("landingBenefitsAssignments")}</li>
            <li>{t("landingBenefitsGrove")}</li>
          </ul>
          <a className="btn btn-primary mt-4 min-h-11" href="/demo">{t("landingBenefitsTry")}</a>
        </article>
        <article className="rounded-2xl bg-base-200 p-5">
          <h3 className="mb-3 text-xl font-semibold">{t("landingBenefitsTeacher")}</h3>
          <p className="mb-3 font-medium">{t("landingBenefitsPlanned")}</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>{t("landingBenefitsClassroom")}</li>
            <li>{t("landingBenefitsProgress")}</li>
          </ul>
        </article>
      </div>
    </section>
  );
}
