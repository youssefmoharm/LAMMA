"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button, buttonStyles } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { SelectField } from "@/components/select-field";
import { TextField } from "@/components/text-field";
import type { Option } from "@/features/catalogue";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import type { Query } from "@/lib/query";

export type Filter =
  | { kind: "select"; name: string; label: string; all: string; options: Option[] }
  | { kind: "check"; name: string; value: string; label: string }
  | { kind: "amount"; name: string; label: string };

type Props = {
  placeholder: string;
  query: Query;
  filters: Filter[];
  /** Left out where there is only one sensible order. */
  sorts?: Option[];
  /** What is applied, in words, with the address that takes it off. */
  applied: { label: string; without: Query }[];
};

/** Everything chosen here lives in the address, so opening a product and going back keeps it. */
export function FilterBar({ placeholder, query, filters, sorts, applied }: Props) {
  const t = useTranslations("filters");
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const searchId = useId();

  const go = (next: Query) =>
    startTransition(() =>
      router.push({ pathname, query: Object.fromEntries(Object.entries(next).filter(([, value]) => value)) }, { scroll: false }),
    );
  const submit = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value).trim()]));
    setOpen(false);
    // Unticked boxes are missing from the form, so clear every filter first.
    const cleared = Object.fromEntries(filters.map((filter) => [filter.name, ""]));
    go(event.currentTarget.role === "search" ? { ...query, ...values } : { ...query, ...cleared, ...values });
  };

  return (
    <div className="mb-8" aria-busy={pending}>
      <div className="flex flex-wrap gap-3">
        <form role="search" onSubmit={submit} className="relative min-w-0 basis-full md:flex-1 md:basis-0">
          <label htmlFor={searchId} className="sr-only">{placeholder}</label>
          <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-text-muted" aria-hidden="true" />
          <input
            key={query.q ?? ""}
            id={searchId}
            type="search"
            name="q"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={100}
            defaultValue={query.q}
            placeholder={placeholder}
            className="block min-h-12 w-full rounded-md border border-control bg-surface py-2.5 ps-11 pe-24 text-base transition-colors placeholder:text-text-muted hover:border-brand [&::-webkit-search-cancel-button]:hidden"
          />
          <button type="submit" className="absolute inset-y-0 end-0 min-h-11 rounded-md px-4 text-sm font-semibold text-brand hover:underline hover:underline-offset-4">
            {t("search")}
          </button>
        </form>
        <Button variant="secondary" className="min-h-12 flex-1 md:flex-none" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          {t("open")}
          {applied.length > 0 && <span className="tabular-nums">({applied.length})</span>}
        </Button>
        {sorts && (
          <div className="flex-1 md:w-52 md:flex-none">
            <SelectField
              key={query.sort ?? ""}
              label={t("sort")}
              hideLabel
              options={sorts}
              defaultValue={query.sort ?? sorts[0]?.value}
              onChange={(event) => go({ ...query, sort: event.target.value })}
            />
          </div>
        )}
      </div>

      {(applied.length > 0 || query.q) && (
        <ul aria-label={t("applied")} className="mt-3 flex flex-wrap items-center gap-x-5">
          {applied.map((item) => (
            <li key={item.label}>
              <Link href={{ pathname, query: item.without }} scroll={false} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline hover:underline-offset-4">
                <span className="sr-only">{t("remove")} </span>
                <bdi>{item.label}</bdi>
                <X className="size-4 text-text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
          <li>
            <Link href={pathname} scroll={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px]">
              {t("reset")}
            </Link>
          </li>
        </ul>
      )}
      <p role="status" className="sr-only">{pending && t("updating")}</p>

      <Dialog open={open} onClose={() => setOpen(false)} title={t("title")}>
        <form onSubmit={submit} className="space-y-5">
          {filters.filter((filter) => filter.kind === "select").map((filter) => (
            <SelectField key={filter.name} name={filter.name} label={filter.label} defaultValue={query[filter.name] ?? ""} options={[{ value: "", label: filter.all }, ...filter.options]} />
          ))}
          <div className="grid grid-cols-2 gap-3 empty:hidden">
            {filters.filter((filter) => filter.kind === "amount").map((filter) => (
              <TextField key={filter.name} name={filter.name} label={filter.label} inputMode="numeric" pattern="[0-9]*" maxLength={9} dir="ltr" defaultValue={query[filter.name]} />
            ))}
          </div>
          <div className="divide-y divide-line border-y border-line empty:hidden">
            {filters.filter((filter) => filter.kind === "check").map((filter) => (
              <label key={filter.name} className="flex min-h-13 items-center justify-between gap-6 py-2">
                {filter.label}
                <input type="checkbox" name={filter.name} value={filter.value} defaultChecked={query[filter.name] === filter.value} className="size-5 shrink-0 accent-brand" />
              </label>
            ))}
          </div>
          <button type="submit" className={buttonStyles("primary", "w-full")}>{t("apply")}</button>
        </form>
      </Dialog>
    </div>
  );
}
