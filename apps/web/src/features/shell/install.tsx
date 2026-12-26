"use client";

import { Download } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/button";

/** Chrome's offer to install the site. Other browsers have no such event. */
type InstallOffer = Event & { prompt: () => Promise<unknown> };

let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();
const keep = (next: InstallOffer | null) => {
  offer = next;
  listeners.forEach((listener) => listener());
};

// The offer comes once, soon after the first page opens, so it is caught here and not where the button is.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    keep(event as InstallOffer);
  });
  window.addEventListener("appinstalled", () => keep(null));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Loads this file with every page, which is what starts listening. */
export const InstallListener = () => null;

/** Shows only while the browser would accept. An offer works once. */
export function InstallButton({ children }: { children: string }) {
  const ready = useSyncExternalStore(subscribe, () => offer !== null, () => false);
  if (!ready) return null;
  return (
    <Button
      variant="secondary"
      className="mt-4 min-h-12 max-sm:w-full"
      onClick={() => {
        void offer?.prompt();
        keep(null);
      }}
    >
      <Download className="size-4" aria-hidden="true" />
      {children}
    </Button>
  );
}
