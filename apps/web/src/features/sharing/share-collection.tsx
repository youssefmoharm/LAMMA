"use client";

import { Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Notice } from "@/components/notice";
import { useLibrary } from "@/features/library/library-provider";
import { sendLink } from "@/features/share/send-link";
import { Link } from "@/i18n/navigation";
import { shareCollection, stopSharing } from "./actions";
import type { CollectionSharing } from "./data";

type Props = { collection: { id: string; name: string }; sharing: CollectionSharing };

export function ShareCollectionButton(props: Props) {
  const t = useTranslations("sharing");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Share2 className="size-4" aria-hidden="true" />
        {t("open")}
      </Button>
      <Dialog open={open} onClose={close} title={t("title")}><SharingPanel {...props} onStopped={close} /></Dialog>
    </>
  );
}

/** Messages show in here: a toast would be behind the dialog. */
function SharingPanel({ collection, sharing, onStopped }: Props & { onStopped: () => void }) {
  const t = useTranslations();
  const locale = useLocale();
  const { notify, refreshLists } = useLibrary();
  const [includesOwn, setIncludesOwn] = useState(sharing.includesOwn);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "danger" | "success"; text: string } | null>(null);
  const { key, listed, own, hidden } = sharing;
  const path = `/shared/${key}`;

  /** The page around this holds the truth, so it is read again after every change. */
  async function run(work: () => Promise<boolean>): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setMessage(null);
    const stored = await work().catch(() => false);
    setBusy(false);
    if (stored) refreshLists();
    else setMessage({ tone: "danger", text: t("errors.generic") });
    return stored;
  }

  async function choose(include: boolean) {
    if (busy) return;
    setIncludesOwn(include);
    if (key && !(await run(() => shareCollection(collection.id, include)))) setIncludesOwn(!include);
  }

  async function send() {
    const result = await sendLink(`/${locale}${path}`, collection.name);
    if (result !== "sent") setMessage({ tone: result === "copied" ? "success" : "danger", text: t(result === "copied" ? "share.copied" : "sharing.copyFailed") });
  }

  async function stop() {
    if (!(await run(() => stopSharing(collection.id)))) return;
    onStopped();
    notify(t("sharing.stopped"));
  }

  return (
    <div className="space-y-5">
      <p className="text-text-muted">{t(key ? "sharing.on" : "sharing.off")}</p>
      <div className="border-y border-line py-3">
        <p className="font-medium">{t("sharing.shows", { shown: listed + (includesOwn ? own : 0), total: listed + own + hidden })}</p>
        {own > 0 && <OwnFindsChoice count={own} checked={includesOwn} busy={busy} onChange={choose} />}
        {hidden > 0 && <p className="mt-1 text-sm text-text-muted">{t("sharing.hidden", { count: hidden })}</p>}
      </div>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {key ? (
        <>
          <Button className="w-full" onClick={send}><Share2 className="size-4" aria-hidden="true" />{t("sharing.send")}</Button>
          <Link href={path} prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand">
            {t("sharing.preview")}
          </Link>
          <div className="border-t border-line pt-5">
            <Button variant="danger" className="w-full" aria-disabled={busy} onClick={stop}>{t("sharing.stop")}</Button>
            <p className="mt-2 text-sm text-text-muted">{t("sharing.stopHint")}</p>
          </div>
        </>
      ) : (
        <Button className="w-full" aria-disabled={busy} onClick={() => run(() => shareCollection(collection.id, includesOwn))}>{t("sharing.create")}</Button>
      )}
    </div>
  );
}

function OwnFindsChoice({ count, checked, busy, onChange }: { count: number; checked: boolean; busy: boolean; onChange: (include: boolean) => void }) {
  const t = useTranslations("sharing");
  const hint = useId();
  return (
    <div className="mt-1">
      <label className="flex min-h-11 items-center gap-3 py-1">
        <input
          type="checkbox"
          checked={checked}
          aria-disabled={busy}
          aria-describedby={hint}
          onChange={(event) => onChange(event.target.checked)}
          className="size-5 shrink-0 accent-brand"
        />
        {t("includeOwn", { count })}
      </label>
      <p id={hint} className="text-sm text-text-muted">{t("includeOwnHint")}</p>
    </div>
  );
}
