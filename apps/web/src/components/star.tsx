import { star24 } from "@lamma/core/brand";

/** Lit means "part of your LAMMA": followed, saved, chosen, or where you are. */
export function Star({ lit = true, className = "size-4" }: { lit?: boolean; className?: string }) {
  return (
    <svg
      key={String(lit)}
      viewBox="0 0 24 24"
      className={`shrink-0 ${lit ? "animate-star" : ""} ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={star24}
        fill={lit ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={lit ? 0 : 1.75}
        strokeLinejoin="round"
      />
    </svg>
  );
}
