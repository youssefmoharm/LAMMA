import { UserRound } from "lucide-react";

export function Avatar({ url, name, className }: { url: string | null; name: string | null; className: string }) {
  if (url) {
    // The link is private, signed and short-lived, so image optimisation cannot cache it.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`rounded-full object-cover ${className}`} />;
  }
  return (
    <span aria-hidden="true" className={`grid place-items-center rounded-full bg-surface-muted font-semibold text-brand ${className}`}>
      {name ? [...name][0]?.toUpperCase() : <UserRound className="size-1/2" />}
    </span>
  );
}
