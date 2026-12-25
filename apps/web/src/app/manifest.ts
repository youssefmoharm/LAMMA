import { colors } from "@lamma/core/brand";
import type { MetadataRoute } from "next";

/**
 * Makes LAMMA installable. Once installed on Android it also appears in the
 * share sheet, and what is shared opens the Add page with the link filled in.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "LAMMA لَمّة",
    short_name: "LAMMA",
    description: "Your Style. Your LAMMA.",
    start_url: "/home",
    display: "standalone",
    background_color: colors.ivory,
    theme_color: colors.ivory,
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: { action: "/add", method: "GET", enctype: "application/x-www-form-urlencoded", params: { title: "title", text: "text", url: "url" } },
  };
}
