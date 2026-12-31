"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/button";
import { usePathname } from "@/i18n/navigation";

type Variant = "primary" | "secondary" | "quiet";
type Props = { to: "sign-in" | "sign-up"; variant?: Variant; className?: string };

/** A way in that comes back to this very page. */
export function JoinLink({ to, variant, className }: Props) {
  const t = useTranslations("visitors");
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return (
    <ButtonLink
      href={{ pathname: `/${to}`, query: { next: query ? `${pathname}?${query}` : pathname } }}
      rel="nofollow"
      prefetch={false}
      variant={variant}
      className={className}
    >
      {t(to === "sign-in" ? "signIn" : "signUp")}
    </ButtonLink>
  );
}
