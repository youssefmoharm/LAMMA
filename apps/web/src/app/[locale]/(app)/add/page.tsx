import { findLink } from "@lamma/core/urls";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { LinkForm } from "@/features/adding/link-form";
import { Link } from "@/i18n/navigation";
import type { RawQuery } from "@/lib/query";

export const maxDuration = 30;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("add");
  return { title: t("title") };
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/** The share sheet opens this page too. Most Android apps put the link in the text, not in `url`. */
export default async function AddPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const [query, t] = await Promise.all([searchParams, getTranslations("add")]);
  const sent = [query.url, query.text, query.title].map(one).filter(Boolean);
  const link = [...sent, one(query.link)].map(findLink).find((item) => /^https?:\/\//i.test(item))?.slice(0, 2048);
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={t("intro")} />
      <div className="grid gap-14 lg:grid-cols-[7fr_5fr] lg:gap-20">
        <div>
          {sent.length > 0 && <div className="mb-6"><Notice tone={link ? "neutral" : "danger"}>{t(link ? "sharedLink" : "sharedNoLink")}</Notice></div>}
          <LinkForm key={link} kind="product" link={link} shared={sent.length > 0} />
        </div>
        <div>
          <h2 className="text-section font-semibold">{t("nextTitle")}</h2>
          <ol className="mt-3 divide-y divide-line border-y border-line">
            {(["step1", "step2", "step3"] as const).map((step) => <li key={step} className="py-3.5">{t(step)}</li>)}
          </ol>
          <h2 className="mt-10 text-section font-semibold">{t("shareTitle")}</h2>
          <p className="mt-2 text-text-muted">{t("shareAndroid")}</p>
          <p className="mt-2 text-text-muted">{t("shareIphone")}</p>
          <p className="mt-8">
            <Link href="/add/brand" className="inline-flex min-h-11 items-center font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand">{t("orBrand")}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
