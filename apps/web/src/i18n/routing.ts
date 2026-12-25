import { locales } from "@lamma/core/locales";
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales,
  // Egypt first: Arabic is used when the browser states no supported preference.
  defaultLocale: "ar",
});
