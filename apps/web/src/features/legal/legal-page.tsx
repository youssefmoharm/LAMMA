import type { Locale } from "@lamma/core/locales";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { operator } from "./operator";

type Section = { title: string; text: string };
type Props = { locale: Locale; title: string; intro: string; updated: Date; sections: Section[] };

/** Blank lines separate the blocks. A block of lines that start with a dash is a list. */
const Text = ({ text }: { text: string }) =>
  text.split("\n\n").map((block) =>
    block.startsWith("- ") ? (
      <ul key={block} className="list-disc space-y-1.5 ps-5">{block.split("\n").map((item) => <li key={item}>{item.slice(2)}</li>)}</ul>
    ) : <p key={block}>{block}</p>,
  );

async function Contact({ locale }: { locale: Locale }) {
  if (!operator) return null;
  const { name, email } = operator;
  const t = await getTranslations({ locale, namespace: "legal" });
  return (
    <section className="border-t border-line py-8">
      <h2 className="text-section font-semibold">{t("contact")}</h2>
      <p className="mt-3">
        {t.rich("contactText", {
          name: name[locale],
          email: () => <a href={`mailto:${email}`} dir="ltr" className="font-semibold text-brand underline underline-offset-4">{email}</a>,
        })}
      </p>
    </section>
  );
}

/** How a legal page looks. What it says is up to the page. */
export async function LegalPage({ locale, title, intro, updated, sections }: Props) {
  const [t, format] = await Promise.all([getTranslations({ locale, namespace: "legal" }), getFormatter({ locale })]);
  return (
    <article className="page">
      <PageHeader title={title} intro={intro} />
      <p className="text-sm text-text-muted">{t("updated", { date: format.dateTime(updated, { dateStyle: "long" }) })}</p>
      <div className="mt-8 max-w-2xl">
        {sections.map((section) => (
          <section key={section.title} className="border-t border-line py-8">
            <h2 className="text-section font-semibold">{section.title}</h2>
            <div className="mt-3 space-y-3"><Text text={section.text} /></div>
          </section>
        ))}
        <Contact locale={locale} />
      </div>
    </article>
  );
}
