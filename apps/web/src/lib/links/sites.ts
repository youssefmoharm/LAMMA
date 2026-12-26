import { siteDomain } from "@lamma/core/urls";

const under = (names: string) => new RegExp(`(?:^|\\.)(?:${names})$`);

// Posts and ads there need an account to read, and their terms rule out
// automated reading, so LAMMA does not try.
const social = under("facebook\\.com|fb\\.com|fb\\.me|fb\\.watch|instagram\\.com|threads\\.(?:net|com)|tiktok\\.com|x\\.com|twitter\\.com|snapchat\\.com|pinterest\\.[a-z.]+|pin\\.it|youtube\\.com|youtu\\.be|linkedin\\.com|t\\.me|wa\\.me|whatsapp\\.com");
// Many sellers share these, so the address does not identify one brand.
const shared = under("amazon\\.[a-z.]+|noon\\.com|jumia\\.[a-z.]+|ebay\\.[a-z.]+|etsy\\.com|aliexpress\\.com|trendyol\\.com|temu\\.com|linktr\\.ee|myshopify\\.com|google\\.[a-z.]+");

// These only forward, so where they lead has to be found before asking whose site it is.
const short = under("bit\\.ly|tinyurl\\.com|t\\.co|goo\\.gl|cutt\\.ly|rebrand\\.ly|rb\\.gy|is\\.gd|ow\\.ly|shorturl\\.at");
export const isShortLink = (url: URL): boolean => short.test(siteDomain(url));

/** The front page of a site, in any language. That is a shop and not one of its products. */
export const isFrontPage = (url: URL): boolean => /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/?)?$/i.test(url.pathname);

export const isSocial = (url: URL): boolean => social.test(siteDomain(url));
/** A site that cannot stand for a brand. One shop on a shared host, like x.myshopify.com, can. */
export const isSharedSite = (url: URL): boolean =>
  isSocial(url) || (shared.test(siteDomain(url)) && !/^[^.]+\.myshopify\.com$/.test(siteDomain(url)));
