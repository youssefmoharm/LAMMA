import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";

export default function NotFound() {
  const t = useTranslations("problems");
  return (
    <main className="page grid min-h-svh content-center">
      <EmptyState heading="h1" title={t("notFoundTitle")} text={t("notFoundText")}>
        <ButtonLink href="/">{t("goHome")}</ButtonLink>
      </EmptyState>
    </main>
  );
}
