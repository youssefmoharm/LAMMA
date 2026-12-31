"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "@/components/dialog";
import { JoinLink } from "./join-links";

/** What a visitor gets for pressing something that only an account can remember. */
export function JoinDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("visitors");
  return (
    <Dialog open={open} onClose={onClose} title={t("title")}>
      <p className="text-text-muted">{t("text")}</p>
      <div className="mt-6 grid gap-3">
        <JoinLink to="sign-up" />
        <JoinLink to="sign-in" variant="secondary" />
      </div>
    </Dialog>
  );
}
