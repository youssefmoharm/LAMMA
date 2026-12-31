"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/button";
import { Notice } from "@/components/notice";
import { Star } from "@/components/star";
import { SubmitButton } from "@/components/submit-button";
import type { BrandSummary, Category } from "@/features/catalogue";
import { getPathname } from "@/i18n/navigation";
import { idle, type FormState } from "@/lib/action-state";
import { saveChoices } from "./actions";

type Props = {
  interests: Category[];
  brands: Pick<BrandSummary, "id" | "name">[];
  chosenInterests?: string[];
  /** Editing an existing choice from settings, rather than first-run setup. */
  editing?: boolean;
};

export function OnboardingForm({ interests, brands, chosenInterests = [], editing = false }: Props) {
  const t = useTranslations("onboarding");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  // Home is opened as a new page. The router may still remember "go to
  // onboarding" as the answer for Home, and would bounce between the two forever.
  const saveAndLeave = async (previous: FormState, form: FormData) => {
    const result = await saveChoices(previous, form);
    if (result.status === "success") {
      window.location.replace(getPathname({ href: result.values?.next ?? "/home", locale }));
      await new Promise(() => {}); // Keeps the button busy until the page changes.
    }
    return result;
  };
  const [state, action] = useActionState(saveAndLeave, idle);
  const [picked, setPicked] = useState({ interest: new Set(chosenInterests), brand: new Set<string>() });
  const [step, setStep] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const total = !editing && brands.length > 0 ? 2 : 1;
  const onBrands = step === 2;

  // Tell keyboard and screen-reader users that the step changed.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const go = (next: number) => {
    moved.current = true;
    setStep(next);
    window.scrollTo({ top: 0 });
  };
  const toggle = (kind: "interest" | "brand", id: string) =>
    setPicked((current) => {
      const next = new Set(current[kind]);
      if (!next.delete(id)) next.add(id);
      return { ...current, [kind]: next };
    });

  const group = onBrands ? "brand" : "interest";
  const options = onBrands ? brands : interests;

  return (
    <form action={action}>
      {editing && <input type="hidden" name="return" value="settings" />}
      {[...picked.interest].map((id) => <input key={id} type="hidden" name="interest" value={id} />)}
      {[...picked.brand].map((id) => <input key={id} type="hidden" name="brand" value={id} />)}

      <div key={step} className="animate-rise">
        {total > 1 && <p className="mb-3 text-sm font-semibold text-text-muted">{t("step", { current: String(step), total: String(total) })}</p>}
        <h1 ref={heading} tabIndex={-1} id="step-title" className="display text-display outline-none">
          {t(editing ? "editTitle" : onBrands ? "brandsTitle" : "interestsTitle")}
        </h1>
        <p className="mt-3 max-w-xl text-lg text-text-muted">{t(onBrands ? "brandsIntro" : "interestsIntro")}</p>

        <div role="group" aria-labelledby="step-title" className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-4">
          {options.map((option) => {
            const selected = picked[group].has(option.id);
            return (
              <label
                key={option.id}
                className={`relative flex min-h-32 flex-col justify-end p-4 transition-colors duration-200 has-focus-visible:outline-2 has-focus-visible:-outline-offset-4 ${selected ? "outline-accent" : "outline-brand"} sm:min-h-44 sm:p-5 ${
                  selected ? "bg-brand text-on-brand" : "bg-background hover:bg-surface-muted"
                }`}
              >
                <input
                  type="checkbox"
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  checked={selected}
                  onChange={() => toggle(group, option.id)}
                />
                <span className={`pointer-events-none absolute end-4 top-4 sm:end-5 sm:top-5 ${selected ? "text-accent" : "text-control"}`}>
                  <Star lit={selected} className="size-6" />
                </span>
                <span className="font-display text-lg font-semibold leading-snug sm:text-xl"><bdi>{option.name}</bdi></span>
              </label>
            );
          })}
        </div>
      </div>

      {state.formError && (
        <div className="mt-6"><Notice tone="danger">{tErrors(state.formError)}</Notice></div>
      )}

      <div className="sticky bottom-0 mt-8 flex flex-wrap items-center gap-3 border-t border-line bg-background py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p role="status" className="me-auto text-sm text-text-muted">{t("selected", { count: picked[group].size })}</p>
        {editing ? (
          <>
            <ButtonLink href="/settings" variant="quiet">{t("cancel")}</ButtonLink>
            <SubmitButton>{t("save")}</SubmitButton>
          </>
        ) : (
          <>
            {onBrands ? (
              <Button variant="quiet" onClick={() => go(1)}>{t("back")}</Button>
            ) : (
              <SubmitButton variant="quiet" name="intent" value="skip">{t("skip")}</SubmitButton>
            )}
            {step < total ? (
              <Button key="next" onClick={() => go(2)}>{t("next")}</Button>
            ) : (
              <SubmitButton key="finish">{t("finish")}</SubmitButton>
            )}
          </>
        )}
      </div>
    </form>
  );
}
