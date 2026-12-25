import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getInterestIds, getInterestOptions } from "@/features/catalogue";
import { OnboardingForm } from "@/features/onboarding/onboarding-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onboarding");
  return { title: t("editTitle") };
}

export default async function InterestsPage() {
  const locale = await getLocale();
  const [interests, chosen] = await Promise.all([getInterestOptions(locale), getInterestIds()]);
  return (
    <div className="page pt-10 sm:pt-16">
      <OnboardingForm interests={interests} brands={[]} chosenInterests={chosen} editing />
    </div>
  );
}
