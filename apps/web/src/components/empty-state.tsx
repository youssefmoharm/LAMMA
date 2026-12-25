import type { ReactNode } from "react";
import { BrandSymbol } from "./logo";

export function EmptyState({
  title,
  text,
  heading: Heading = "h2",
  children,
}: {
  title: string;
  text: string;
  heading?: "h1" | "h2";
  children?: ReactNode;
}) {
  return (
    <div className="grid items-center gap-8 border-y border-line py-12 sm:grid-cols-[auto_1fr] sm:gap-14 sm:py-16">
      <BrandSymbol className="h-20 w-auto sm:h-28" />
      <div className="max-w-lg">
        <Heading className="display text-title">{title}</Heading>
        <p className="mt-3 text-text-muted">{text}</p>
        {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
      </div>
    </div>
  );
}
