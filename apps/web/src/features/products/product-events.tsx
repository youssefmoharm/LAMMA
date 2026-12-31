"use client";

import { ArrowUpRight } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { buttonStyles } from "@/components/button";
import { useLibrary } from "@/features/library/library-provider";
import { recordEvent } from "./actions";

const record = (...event: Parameters<typeof recordEvent>) => void recordEvent(...event).catch(() => undefined);

/** Counts a shopper's visit in the browser, so that loading a page ahead of time does not. Visitors are not followed. */
export function RecordView({ productId }: { productId: string }) {
  const visiting = useLibrary().invite !== null;
  useEffect(() => {
    if (!visiting) record(productId, "view");
  }, [productId, visiting]);
  return null;
}

/** A plain link to the merchant's own address. It works even if recording fails. */
export function StoreLink({ productId, url, children }: { productId: string; url: string; children: ReactNode }) {
  const visiting = useLibrary().invite !== null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => !visiting && record(productId, "outbound_click")}
      className={buttonStyles("primary", "min-h-13 w-full text-base")}
    >
      {children}
      <ArrowUpRight className="size-5 rtl:-scale-x-100" aria-hidden="true" />
    </a>
  );
}
