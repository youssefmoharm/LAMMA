import { siteDomain } from "@lamma/core/urls";

const under = (names: string) => new RegExp(`(?:^|\\.)(?:${names})$`);

// Posts and ads there need an account to read, and their terms rule out
// automated reading, so LAMMA does not try.
const social = under("facebook\\.com|fb\\.com|fb\\.me|fb\\.watch|instagram\\.com|threads\\.(?:net|com)|tiktok\\.com|x\\.com|twitter\\.com|snapchat\\.com|pinterest\\.[a-z.]+|pin\\.it|youtube\\.com|youtu\\.be|linkedin\\.com|t\\.me|wa\\.me|whatsapp\\.com");
// Many sellers share these, so the address does not identify one brand.
const shared = under("amazon\\.[a-z.]+|noon\\.com|jumia\\.[a-z.]+|ebay\\.[a-z.]+|etsy\\.com|aliexpress\\.com|trendyol\\.com|temu\\.com|linktr\\.ee|salla\\.sa|google\\.[a-z.]+");
// These give each shop a name of its own in front of theirs. One that is missing
// here does no harm to its shops: the database never takes them for one brand.
const platforms = "myshopify\\.com|wuiltstore\\.com|wuiltweb\\.com|zammit\\.shop|expandcart\\.com|myeasyorders\\.com|easy-orders\\.net|youcan\\.shop|youcan\\.store|zid\\.store|wixsite\\.com|square\\.site|webflow\\.io|wordpress\\.com|blogspot\\.com|vercel\\.app|netlify\\.app|github\\.io|web\\.app|pages\\.dev|framer\\.website|lovable\\.app|carrd\\.co";
const onPlatform = under(platforms);
const shopOnPlatform = new RegExp(`^[^.]+\\.(?:${platforms})$`);
// Endings that anyone can register under, such as com.eg. They are nobody's site.
const ending = /^(?:(?:com|net|org|edu|gov|mil|co|ac)\.[a-z]{2}|(?:me|info|tv|name|sport|eun|sci)\.eg)$/;

// These only forward, so where they lead has to be found before asking whose site it is.
const short = under("bit\\.ly|tinyurl\\.com|t\\.co|goo\\.gl|cutt\\.ly|rebrand\\.ly|rb\\.gy|is\\.gd|ow\\.ly|shorturl\\.at");
export const isShortLink = (url: URL): boolean => short.test(siteDomain(url));

/** The front page of a site, in any language. That is a shop and not one of its products. */
export const isFrontPage = (url: URL): boolean => /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/?)?$/i.test(url.pathname);

export const isSocial = (url: URL): boolean => social.test(siteDomain(url));
/** A site that cannot stand for a brand. One shop on a platform, like x.myshopify.com, can. */
export function isSharedSite(url: URL): boolean {
  const site = siteDomain(url);
  return social.test(site) || shared.test(site) || ending.test(site) || (onPlatform.test(site) && !shopOnPlatform.test(site));
}
