import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { AdminNav } from "@/features/admin/admin-nav";
import { getRoles, requireStaff } from "@/features/admin/data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  await requireStaff();
  const [roles, messages] = await Promise.all([getRoles(), getMessages()]);
  return (
    <NextIntlClientProvider messages={messages}>
      <div className="page pt-4"><AdminNav showStaff={roles.includes("admin")} /></div>
      {children}
    </NextIntlClientProvider>
  );
}
