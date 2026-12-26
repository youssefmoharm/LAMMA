"use client";

import { useTranslations } from "next-intl";
import { useLinkStatus } from "next/link";
import { Link, usePathname } from "@/i18n/navigation";
import { maxItems, pageSize, type Query } from "@/lib/query";
import { buttonStyles } from "./button";

function Label() {
  const t = useTranslations("common");
  const { pending } = useLinkStatus();
  return <span role="status">{t(pending ? "loading" : "showMore")}</span>;
}

/** The count lives in the address, so Back returns to the same place in the list. */
export function ShowMore({ query, shown, hasMore, name = "n" }: {
  query: Query;
  shown: number;
  hasMore: boolean;
  /** Where the count is kept, for a page with two lists. */
  name?: string;
}) {
  const t = useTranslations("common");
  const pathname = usePathname();
  if (!hasMore) return null;
  return (
    <div className="mt-14 flex justify-center">
      {shown < maxItems ? (
        <Link href={{ pathname, query: { ...query, [name]: String(shown + pageSize) } }} replace scroll={false} prefetch={false} className={buttonStyles("secondary", "min-w-48")}>
          <Label />
        </Link>
      ) : (
        <p className="text-text-muted">{t("listEnd")}</p>
      )}
    </div>
  );
}
