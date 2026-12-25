import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/button";

/** For a link from an email that was used already, is too old, or was cut short. */
export function DeadLink({ href, action }: { href: string; action: string }) {
  const t = useTranslations("auth");
  return (
    <div className="space-y-5">
      <h1 className="display text-title">{t("linkExpiredTitle")}</h1>
      <p className="text-text-muted">{t("linkExpired")}</p>
      <ButtonLink href={href}>{action}</ButtonLink>
    </div>
  );
}
