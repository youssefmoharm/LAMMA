import type { RecordStatus } from "@lamma/database/types";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { buttonStyles } from "@/components/button";
import { SelectField } from "@/components/select-field";
import type { Query } from "@/lib/query";

/** A plain GET form: the address holds the search. */
export function TableFilters({ query, extra = [] }: { query: Query; extra?: { value: string; label: string }[] }) {
  const t = useTranslations("admin");
  const options = (["pending", "published", "rejected", "archived"] as const).map((value) => ({ value, label: t(value) }));
  return (
    <form role="search" className="mb-6 grid items-end gap-3 sm:grid-cols-[1fr_12rem_auto]">
      <div className="relative">
        <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-text-muted" aria-hidden="true" />
        <input type="search" name="q" aria-label={t("search")} placeholder={t("search")} defaultValue={query.q} maxLength={100} className="block min-h-12 w-full rounded-md border border-control bg-surface py-2.5 ps-11 pe-3.5 text-base hover:border-brand" />
      </div>
      <SelectField name="status" label={t("status")} hideLabel defaultValue={query.status ?? ""} options={[{ value: "", label: t("all") }, ...options, ...extra]} />
      <button type="submit" className={buttonStyles("secondary", "min-h-12")}>{t("filter")}</button>
    </form>
  );
}

/** Scrolls inside its own frame on small screens, and can be reached by keyboard. */
export function Table({ label, head, children }: { label: string; head: string[]; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto border-y border-line">
      <table className="w-full min-w-xl border-collapse text-start text-[0.9375rem]">
        <thead>
          <tr className="border-b border-line text-sm text-text-muted">
            {head.map((title) => <th key={title} scope="col" className="py-3 pe-6 text-start font-semibold">{title}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:py-2.5 [&_td]:pe-6 [&_td]:align-middle">{children}</tbody>
      </table>
    </div>
  );
}

export function StatusLabel({ status }: { status: RecordStatus }) {
  const t = useTranslations("admin");
  const tone = { pending: "border-control bg-surface text-text", published: "border-brand bg-brand text-on-brand", rejected: "border-danger text-danger", archived: "border-line text-text-muted" }[status];
  return <span className={`inline-block rounded-sm border px-2 py-0.5 text-sm font-medium whitespace-nowrap ${tone}`}>{t(status)}</span>;
}
