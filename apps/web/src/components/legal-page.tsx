import type { Locale } from "@lamma/core/locales";
import { getFormatter, getTranslations } from "next-intl/server";
import { operator } from "@/lib/operator";
import { PageHeader } from "./page-header";

const sections = {
  privacy: ["collect", "use", "others", "companies", "stores", "cookies", "where", "keep", "rights", "protect", "young", "changes"],
  terms: ["what", "shops", "account", "add", "brands", "limits", "end", "changes", "law"],
} as const;

/** Blank lines separate the blocks. A block of lines that start with a dash is a list. */
const Text = ({ text }: { text: string }) =>
  text.split("\n\n").map((block) =>
    block.startsWith("- ") ? (
      <ul key={block} className="list-disc space-y-1.5 ps-5">{block.split("\n").map((item) => <li key={item}>{item.slice(2)}</li>)}</ul>
    ) : <p key={block}>{block}</p>,
  );

export async function LegalPage({ page, locale, updated }: { page: keyof typeof sections; locale: Locale; updated: Date }) {
  const [t, format] = await Promise.all([getTranslations({ locale, namespace: "legal" }), getFormatter({ locale })]);
  return (
    <article className="page">
      <PageHeader title={t(`${page}.title`)} intro={t(`${page}.intro`)} />
      <p className="text-sm text-text-muted">{t("updated", { date: format.dateTime(updated, { dateStyle: "long" }) })}</p>
      <div className="mt-8 max-w-2xl">
        {sections[page].map((name) => {
          // The keys of both pages are listed above, which is more than TypeScript can match up here.
          const say = t as unknown as (key: string) => string;
          return (
            <section key={name} className="border-t border-line py-8">
              <h2 className="text-section font-semibold">{say(`${page}.${name}.title`)}</h2>
              <div className="mt-3 space-y-3"><Text text={say(`${page}.${name}.text`)} /></div>
            </section>
          );
        })}
        {operator && (
          <section className="border-t border-line py-8">
            <h2 className="text-section font-semibold">{t("contact")}</h2>
            <p className="mt-3">
              {t.rich("contactText", {
                name: operator.name[locale],
                email: () => <a href={`mailto:${operator!.email}`} dir="ltr" className="font-semibold text-brand underline underline-offset-4">{operator!.email}</a>,
              })}
            </p>
          </section>
        )}
      </div>
    </article>
  );
}
