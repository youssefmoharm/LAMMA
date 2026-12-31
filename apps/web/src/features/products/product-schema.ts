import type { Availability } from "@lamma/database/types";
import type { ProductDetails } from "@/features/catalogue";

const stock: Partial<Record<Availability, string>> = {
  in_stock: "https://schema.org/InStock",
  out_of_stock: "https://schema.org/OutOfStock",
};

type Facts = Pick<ProductDetails, "title" | "description" | "brand" | "price" | "availability" | "merchant" | "url">;

/**
 * The product in schema.org's words. It says no more than the page does: a
 * price checked too long ago is left out, and so is stock nobody has checked.
 */
export function productSchema(product: Facts, page: string, images: string[]): object {
  const { price, brand, description } = product;
  const availability = stock[product.availability];
  return {
    "@type": "Product",
    name: product.title,
    url: page,
    ...(images.length > 0 && { image: images }),
    ...(description && { description }),
    ...(brand && { brand: { "@type": "Brand", name: brand.name } }),
    ...(price && !price.stale && !price.personal && {
      offers: {
        "@type": "Offer",
        price: price.amount,
        priceCurrency: price.currency,
        url: product.url,
        seller: { "@type": "Organization", name: product.merchant },
        ...(availability && { availability }),
      },
    }),
  };
}
