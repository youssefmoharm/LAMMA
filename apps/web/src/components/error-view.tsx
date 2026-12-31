"use client";

import { useTranslations } from "next-intl";
import { useReportFailure } from "@/features/visits/report-failure";
import { Button } from "./button";
import { EmptyState } from "./empty-state";

export function ErrorView({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useTranslations();
  useReportFailure(error);
  return (
    <div role="alert" className="page py-16">
      <EmptyState heading="h1" title={t("problems.errorTitle")} text={t("problems.errorText")}>
        <Button onClick={retry}>{t("common.retry")}</Button>
      </EmptyState>
    </div>
  );
}
