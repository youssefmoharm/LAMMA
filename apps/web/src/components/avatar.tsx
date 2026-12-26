import { UserRound } from "lucide-react";

export function Avatar({ url, name, className }: { url: string | null; name: string | null; className: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- already small, and only its owner may load it
    return <img src={url} alt="" className={`rounded-full object-cover ${className}`} />;
  }
  return (
    <span aria-hidden="true" className={`grid place-items-center rounded-full bg-surface-muted font-semibold text-brand ${className}`}>
      {name ? [...name][0]?.toUpperCase() : <UserRound className="size-1/2" />}
    </span>
  );
}
