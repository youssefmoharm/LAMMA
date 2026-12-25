// Separate from validation so that browser code can use it without loading zod.
export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];
