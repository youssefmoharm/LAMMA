import { notFound } from "next/navigation";
import { loadProduct } from "@/features/products/load";
import { opensPage } from "@/lib/opens-page";

/** Answers 404 for a product that isn't there. The page can't: it arrives after its placeholder, too late for that. */
export default async function ProductLayout({ children, params }: LayoutProps<"/[locale]/product/[id]">) {
  if ((await opensPage()) && !(await loadProduct((await params).id))) notFound();
  return children;
}
