import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

type Tab = { key: string; label: string; href: ComponentProps<typeof Link>["href"]; current: boolean };

/** One choice out of a few, kept in the address. Scrolls sideways when there are more than fit. */
export function FilterTabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="mb-6 flex gap-x-6 overflow-x-auto border-b border-line">
      {tabs.map(({ key, label: name, href, current }) => (
        <Link
          key={key}
          href={href}
          scroll={false}
          prefetch={false}
          aria-current={current ? "true" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center border-b-2 font-semibold ${current ? "border-brand text-brand" : "border-transparent text-text-muted hover:text-text"}`}
        >
          <bdi>{name}</bdi>
        </Link>
      ))}
    </nav>
  );
}
