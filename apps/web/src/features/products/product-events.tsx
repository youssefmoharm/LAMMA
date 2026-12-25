"use client";

import { ArrowUpRight } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { buttonStyles } from "@/components/button";
import { recordEvent } from "./actions";

const record = (...event: Parameters<typeof recordEvent>) => void recordEvent(...event).catch(() => undefined);

/** Counts a visit in the browser, so that loading a page ahead of time does not. */
export function RecordView({ productId }: { productId: string }) {
  useEffect(() => record(productId, "view"), [productId]);
  return null;
}

/** A plain link to the merchant's own address. It works even if recording fails. */
export function StoreLink({ productId, url, children }: { productId: string; url: string; children: ReactNode }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => record(productId, "outbound_click")}
      className={buttonStyles("primary", "min-h-13 w-full text-base")}
    >
      {children}
      <ArrowUpRight className="size-5 rtl:-scale-x-100" aria-hidden="true" />
    </a>
  );
}
