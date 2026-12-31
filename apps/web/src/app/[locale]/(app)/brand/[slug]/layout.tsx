import { notFound } from "next/navigation";
import { loadBrand } from "@/features/brands/load";
import { opensPage } from "@/lib/opens-page";

/** Answers 404 for a brand that isn't there. The page can't: it arrives after its placeholder, too late for that. */
export default async function BrandLayout({ children, params }: LayoutProps<"/[locale]/brand/[slug]">) {
  if ((await opensPage()) && !(await loadBrand((await params).slug))) notFound();
  return children;
}
