import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { getUserId } from "@/lib/session";
import { JoinLink } from "./join-links";

/**
 * For a product or brand that is gone, or that this visitor may not see. Both
 * read the same, so that the page gives nothing away about private ones.
 */
export async function UnavailablePage() {
  const [t, tDiscover, userId] = await Promise.all([getTranslations("problems"), getTranslations("discover"), getUserId()]);
  return (
    <div className="page pt-10 sm:pt-16">
      <EmptyState heading="h1" title={t(userId ? "notFoundTitle" : "yoursTitle")} text={t(userId ? "notFoundText" : "yoursText")}>
        <ButtonLink href="/discover">{tDiscover("title")}</ButtonLink>
        {!userId && <JoinLink to="sign-in" variant="secondary" />}
      </EmptyState>
    </div>
  );
}
