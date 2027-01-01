import { CardsSkeleton } from "@/features/products/product-grid";

export default function BrandLoading() {
  return (
    <>
      <div className="bg-brand py-10 sm:py-14">
        <div className="page animate-pulse">
          <div className="size-20 rounded-sm bg-brand-hover sm:size-24" />
          <div className="mt-6 h-12 w-56 rounded-sm bg-brand-hover sm:h-16 sm:w-80" />
          <div className="mt-4 h-5 w-48 rounded-sm bg-brand-hover" />
          <div className="mt-8 h-11 w-28 rounded-md bg-brand-hover" />
        </div>
      </div>
      <div className="page pt-12 lg:pt-16"><CardsSkeleton /></div>
    </>
  );
}
