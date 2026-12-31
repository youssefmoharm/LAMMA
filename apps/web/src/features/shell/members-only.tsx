import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { redirect } from "@/i18n/navigation";
import { requireViewer } from "@/lib/viewer";

/** The layout of every section that belongs to one shopper. See `privateSections`. */
export async function MembersOnly({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  if (!viewer.onboarded) redirect({ href: "/onboarding", locale: await getLocale() });
  return children;
}
