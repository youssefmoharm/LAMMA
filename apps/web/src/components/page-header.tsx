import type { ReactNode } from "react";

/** `children` are the page's own actions. */
export function PageHeader({ title, intro, children }: { title: string; intro?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 pt-10 pb-8 sm:pt-16 sm:pb-12">
      <div className="min-w-0">
        <h1 className="display text-display [overflow-wrap:anywhere]"><bdi>{title}</bdi></h1>
        {intro && <p className="mt-3 max-w-xl text-lg text-text-muted">{intro}</p>}
      </div>
      {children}
    </header>
  );
}
