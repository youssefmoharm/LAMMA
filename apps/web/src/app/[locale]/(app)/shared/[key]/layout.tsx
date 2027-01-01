import { notFound } from "next/navigation";
import { loadShared } from "@/features/sharing/data";
import { opensPage } from "@/lib/opens-page";

/** Answers 404 for a link that opens nothing. The page can't: it arrives after its placeholder, too late for that. */
export default async function SharedLayout({ children, params }: LayoutProps<"/[locale]/shared/[key]">) {
  if ((await opensPage()) && !(await loadShared((await params).key))) notFound();
  return children;
}
