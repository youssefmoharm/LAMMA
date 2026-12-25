"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, type ReactNode } from "react";

/** A sheet from the bottom edge on phones, a centred dialog above that. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="mx-auto mt-auto mb-0 max-h-[88svh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-md bg-background text-text backdrop:bg-text/50 open:animate-rise sm:my-auto sm:max-w-md sm:rounded-md"
    >
      {open && (
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <h2 id={titleId} className="display min-w-0 pt-1.5 text-2xl [overflow-wrap:anywhere]">{title}</h2>
            <button type="button" onClick={onClose} aria-label={t("close")} className="-me-2.5 grid size-11 shrink-0 place-items-center rounded-md text-text-muted hover:text-text">
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
