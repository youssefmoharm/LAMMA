import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

const pages = ["privacy", "terms"] as const;

export function LegalLinks() {
  const t = useTranslations("common");
  return (
    <ul className="flex flex-wrap gap-x-5">
      {pages.map((page) => (
        <li key={page}>
          <Link href={`/${page}`} className="inline-flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-text">
            {t(page)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
