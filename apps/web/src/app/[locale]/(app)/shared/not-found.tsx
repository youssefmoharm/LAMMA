import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";

/** Reads the same for a link that was taken back and for one that never was. */
export default function SharedNotFound() {
  const t = useTranslations();
  return (
    <div className="page pt-10 sm:pt-16">
      <EmptyState heading="h1" title={t("sharing.goneTitle")} text={t("sharing.goneText")}>
        <ButtonLink href="/discover">{t("discover.title")}</ButtonLink>
      </EmptyState>
    </div>
  );
}
