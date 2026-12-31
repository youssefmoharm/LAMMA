"use client";

import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { JoinDialog } from "@/features/visitors/join-dialog";
import { usePathname, useRouter } from "@/i18n/navigation";
import { CollectionPicker } from "./collection-picker";

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };
type Item = { id: string; title: string };
type Library = {
  /** Saves and follows made since the page loaded, so that every copy of a card agrees. */
  marks: Readonly<Record<string, boolean>>;
  mark: (id: string, on: boolean) => void;
  notify: (text: string, action?: Toast["action"]) => void;
  pickCollections: (product: Item) => void;
  /** Reloads the page when what it lists is what just changed. */
  refreshLists: () => void;
  /** Set for visitors only: asks them to join, in place of whatever needs an account. */
  invite: (() => void) | null;
};

const LibraryContext = createContext<Library | null>(null);

export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) throw new Error("useLibrary needs a LibraryProvider");
  return library;
}

export function LibraryProvider({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<Toast | null>(null);
  const [picking, setPicking] = useState<Item | null>(null);
  const [inviting, setInviting] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const mark = useCallback((id: string, on: boolean) => setMarks((current) => ({ ...current, [id]: on })), []);
  const notify = useCallback((text: string, action?: Toast["action"]) => setToast({ id: Date.now(), text, action }), []);
  const refreshLists = useCallback(() => {
    // Home and Discover keep their order while someone is browsing them.
    if (/^\/(?:saved|collections|brands)(?:\/|$)/.test(pathname)) router.refresh();
  }, [pathname, router]);
  const library = useMemo(
    () => ({ marks, mark, notify, pickCollections: setPicking, refreshLists, invite: signedIn ? null : () => setInviting(true) }),
    [marks, mark, notify, refreshLists, signedIn],
  );

  return (
    <LibraryContext value={library}>
      {children}
      <CollectionPicker product={picking} onClose={() => setPicking(null)} />
      <JoinDialog open={inviting} onClose={() => setInviting(false)} />
      <ToastRegion toast={toast} onDone={() => setToast(null)} />
    </LibraryContext>
  );
}

function ToastRegion({ toast, onDone }: { toast: Toast | null; onDone: () => void }) {
  const t = useTranslations("common");
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(onDone, 7000);
    return () => clearTimeout(timer);
  }, [toast, held, onDone]);
  return (
    <section aria-label={t("messages")} className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-8">
      <div role="status">
        {toast && (
          <div
            key={toast.id}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            className="on-dark pointer-events-auto flex min-h-12 animate-rise items-center gap-4 rounded-md bg-brand px-4 text-on-brand"
          >
            <p className="py-3">{toast.text}</p>
            {toast.action && (
              <button
                type="button"
                className="min-h-11 shrink-0 font-semibold text-accent underline-offset-4 hover:underline"
                onClick={() => {
                  toast.action?.run();
                  onDone();
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
