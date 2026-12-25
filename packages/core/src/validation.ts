import { z } from "zod";
import { canonicalUrl, parsePublicUrl, siteDomain, slugify } from "./urls";

/**
 * Input rules shared by web and mobile. Messages are translation keys under
 * `errors`, never display text.
 */
const reservedUsernames = new Set([
  "admin", "administrator", "api", "help", "lamma", "moderator", "official", "root", "support",
]);

export const emailSchema = z.string().trim().toLowerCase().max(254, "email").pipe(z.email("email"));

// bcrypt ignores input past 72 bytes, so longer passwords are refused, not cut.
export const newPasswordSchema = z
  .string()
  .min(8, "passwordShort")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "passwordLong");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/, "username")
  .refine((value) => !reservedUsernames.has(value), "usernameTaken");

export const displayNameSchema = z.string().trim().max(60, "displayName");

export const signUpSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "required"),
});

export const profileSchema = z.object({
  displayName: displayNameSchema.transform((value) => value || null),
  username: z.union([z.literal("").transform(() => null), usernameSchema]),
});

export const idListSchema = z.array(z.uuid()).max(200);

export const collectionNameSchema = z.string().trim().min(1, "required").max(60, "collectionName");

// Staff forms. Everything arrives as text, and an empty field means "not known".
const optionalText = (max: number) =>
  z.string().trim().max(max, "tooLong").transform((value) => value || null);
const publicUrl = z.string().transform((value, context) => {
  const url = parsePublicUrl(value);
  if (!url) {
    context.addIssue({ code: "custom", message: "url" });
    return z.NEVER;
  }
  return url;
});
const amount = z
  .string()
  .trim()
  .regex(/^(?:\d{1,10}(?:\.\d{1,2})?)?$/, "price")
  .transform((value) => (value ? Number(value) : null));
const status = z.enum(["pending", "published", "rejected", "archived"]);

export const brandSchema = z
  .object({
    id: z.uuid().nullable(),
    name: z.string().trim().min(1, "required").max(120, "tooLong"),
    nameAr: optionalText(120),
    slug: z.string().trim().toLowerCase().regex(/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/, "slug").max(60, "tooLong"),
    websiteUrl: z.union([z.literal("").transform(() => null), publicUrl]),
    descriptionEn: optionalText(2000),
    descriptionAr: optionalText(2000),
    origin: z.union([z.literal("").transform(() => null), z.string().regex(/^[A-Z]{2}$/)]),
    status,
    verified: z.boolean(),
    featured: z.boolean(),
    categoryIds: idListSchema,
  })
  .transform((brand, context) => {
    const slug = brand.slug || slugify(brand.name);
    if (!slug) context.addIssue({ code: "custom", path: ["slug"], message: "slug" });
    const { websiteUrl, ...rest } = brand;
    return { ...rest, slug, websiteUrl: websiteUrl?.toString() ?? null, domain: websiteUrl && siteDomain(websiteUrl) };
  });

export const productSchema = z
  .object({
    id: z.uuid().nullable(),
    url: publicUrl,
    title: z.string().trim().min(1, "required").max(300, "tooLong"),
    description: optionalText(5000),
    brandId: z.union([z.literal("").transform(() => null), z.uuid()]),
    merchantName: z.string().trim().min(1, "required").max(120, "tooLong"),
    price: amount,
    originalPrice: amount,
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "currency"),
    availability: z.enum(["unknown", "in_stock", "out_of_stock"]),
    checkedNow: z.boolean(),
    // One https link per line.
    images: z.string().transform((value, context) => {
      const urls = value.split(/\s+/).filter(Boolean).map(parsePublicUrl);
      if (urls.length > 10 || urls.some((url) => url?.protocol !== "https:")) {
        context.addIssue({ code: "custom", message: "imageUrls" });
        return z.NEVER;
      }
      return [...new Set(urls.map(String))];
    }),
    releasedOn: z.union([z.literal("").transform(() => null), z.iso.date("date")]),
    status,
    featured: z.boolean(),
    categoryIds: idListSchema,
  })
  .refine((product) => product.originalPrice === null || (product.price !== null && product.originalPrice > product.price), {
    path: ["originalPrice"],
    message: "originalPrice",
  })
  .transform(({ url, ...rest }) => ({
    ...rest,
    productUrl: url.toString(),
    canonicalUrl: canonicalUrl(url),
    merchantDomain: siteDomain(url),
  }));

export const categorySchema = z.object({
  id: z.uuid().nullable(),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug").max(60, "tooLong"),
  nameEn: z.string().trim().min(1, "required").max(80, "tooLong"),
  nameAr: z.string().trim().min(1, "required").max(80, "tooLong"),
  sortOrder: z.coerce.number("number").int("number").min(0, "number").max(9999, "number"),
  isInterest: z.boolean(),
});

// What a shopper confirms after adding a link.
export const submissionSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1, "required").max(300, "tooLong"),
  brand: optionalText(120),
  price: amount,
  currency: z.string().regex(/^[A-Z]{3}$/, "currency"),
  categoryId: z.union([z.literal("").transform(() => null), z.uuid()]),
  collectionId: z.union([z.literal("").transform(() => null), z.uuid()]),
  photo: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(0).max(23)]),
});

export const brandNameSchema = z.object({ id: z.uuid(), name: z.string().trim().min(1, "required").max(120, "tooLong") });

export const reportSchema = z.object({
  kind: z.enum(["product", "brand"]),
  id: z.uuid(),
  reason: z.enum(["wrong_info", "broken_link", "counterfeit", "inappropriate", "other"], "required"),
  details: optionalText(1000),
});

/** First message per field, ready to be translated. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    // A union reports its branch errors one level down.
    const nested = issue.code === "invalid_union" ? issue.errors.flat().at(-1)?.message : undefined;
    result[key] ??= nested ?? issue.message;
  }
  return result;
}
