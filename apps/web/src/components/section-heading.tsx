import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

export function SectionHeading({ title, href, action }: { title: string; href?: ComponentProps<typeof Link>["href"]; action?: string }) {
  return (
    <div className="mb-5 flex min-h-11 flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <h2 className="display text-title">{title}</h2>
      {href && (
        <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand">
          {action}
        </Link>
      )}
    </div>
  );
}
