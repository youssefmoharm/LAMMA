import type { Category } from "@/features/catalogue";
import { Link } from "@/i18n/navigation";

/** The sections of the shop, set like a magazine's contents. */
export function CategoryIndex({ categories }: { categories: Category[] }) {
  return (
    <ul className="grid border-t border-line sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-3">
      {categories.map((category) => (
        <li key={category.id} className="border-b border-line">
          <Link
            href={{ pathname: "/discover", query: { category: category.slug } }}
            className="display flex min-h-16 items-center py-3 text-2xl transition-colors hover:text-brand hover:underline hover:decoration-accent hover:decoration-4 hover:underline-offset-8"
          >
            {category.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
