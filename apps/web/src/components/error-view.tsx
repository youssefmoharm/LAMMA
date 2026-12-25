"use client";

import { useTranslations } from "next-intl";
import { Button } from "./button";
import { EmptyState } from "./empty-state";

export function ErrorView({ retry }: { retry: () => void }) {
  const t = useTranslations();
  return (
    <div role="alert" className="page py-16">
      <EmptyState heading="h1" title={t("problems.errorTitle")} text={t("problems.errorText")}>
        <Button onClick={retry}>{t("common.retry")}</Button>
      </EmptyState>
    </div>
  );
}
