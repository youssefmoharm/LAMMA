import { CoverSkeleton } from "@/features/products/product-grid";

export default function HomeLoading() {
  return (
    <div className="page pt-8 sm:pt-12">
      <div className="animate-pulse">
        <div className="h-12 w-56 rounded-sm bg-surface-muted sm:h-16 sm:w-80" />
        <div className="mt-5 mb-6 h-17 border-y border-line sm:mt-8 sm:mb-8" />
      </div>
      <CoverSkeleton />
    </div>
  );
}
