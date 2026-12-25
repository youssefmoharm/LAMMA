# Architecture

## Shape

The browser talks only to Next.js, and Next.js talks to Supabase as the signed-in shopper. No Supabase client runs in the browser, so the session cookie is `httpOnly`. No service-role key exists in the app: every query runs under row-level security.

`src/proxy.ts` refreshes the session and resolves the language on each page request. Its redirects are a convenience. Pages check the session again through `requireViewer`, and the database has the final say.

## Decisions

**Access is explicit.** Default privileges are revoked. Each table grants only the columns and operations a client needs, and every table has row-level security. Tables that no client should reach have no grants at all.

**Shared facts and personal edits are separate.** `products` holds what LAMMA knows. A shopper's corrections go in `saved_products.custom_*` and are visible only to them. Clients cannot write to `products`.

**Facts carry evidence.** A product cannot state a price or stock level without `last_verified_at`. A price or availability notification must reference a row in `product_observations`. Both are database constraints.

**Brand is not merchant.** A brand makes a product and a merchant sells it. The outbound link belongs to the merchant.

**Collections hold saved products.** Composite foreign keys tie the collection, the saved product and the owner together, so ownership cannot be mismatched even by faulty code.

**Email links open a page with a button.** Mail scanners open links automatically and would spend a one-time token on page load.

**Sign-up and reset never confirm that an account exists.**

**Arabic is the fallback language.** The browser's preference is used first. Both languages have their own URLs.

**Countries and currencies are data.** Egypt is a row in `countries`, not a constant.

**The feed is one readable function.** `home_feed` adds up plain signals, and its weights are the whole algorithm. It takes a time, so the order holds still while someone scrolls, saves and follows.

**Search folds spelling, never the query.** `private.normalize_search` treats hamza forms, ta marbuta, vowel marks and Arabic digits alike. Products are also found by brand and category name in both languages.

**Claims need a threshold or a date.** "Saved most" needs five people in 30 days. "New arrival" needs a release date stated by the brand. A price older than 14 days is shown as possibly changed.

**Staff change the catalogue through functions.** Staff accounts have no write access to the tables. Each `admin_*` function checks the role, and a new price or stock level is refused unless someone confirms checking it, which records a reading.

**A pasted link is a claim, not a fact.** Shoppers call the database with their own rights, so what LAMMA's server read for them could also be forged. Those details are stored as personal ones, visible only to that shopper. The shared product stays untitled and pending until staff check it. Staff see what was sent as a suggestion.

**Limits come before the request.** `begin_submission` counts a link against the person and the site before anything is fetched: 20 links in 10 minutes and 100 a day for each person, 30 a minute for each site.

**Store pages are fetched carefully.** `src/lib/links/safe-fetch.ts` allows https only, checks every redirect, and connects only to the public address it has just looked up, so a name cannot change its answer in between. Time and unpacked size are limited. LAMMA names itself, follows `robots.txt`, takes a refusal as final, and never reads social posts.

**Photos pass through LAMMA.** `/photo/[key]` takes the id of a stored photo, never an address, so it is not an open proxy. The database decides who may see it. The photo is decoded, resized to one of four widths and re-encoded, so nothing else in the file reaches a browser.

**Sharing never fetches by itself.** Another app can open the add page with a link in it. The shopper still presses the button.

**List state lives in the address.** Search, filters and length survive opening a product and going back.

## Known limits

- Photos are fetched from the store when a cache does not have them. They are not stored, so a photo disappears when the store removes it. The photo route has no limit for each person; add one at the host before a public launch.
- Pages that build their content in the browser often give no details. The shopper types them in.
- Lists stop at 240 items and ask the shopper to search or filter.
- Google sign-in is written but untested, because it needs real credentials. Its button stays hidden until enabled.
- The content security policy blocks framing, plugins and base-tag changes. It does not yet restrict scripts, which needs per-request nonces and would stop public pages from being prerendered.
- There is no self-service account deletion. It is required before the App Store release in Phase 4.
- **Fix before a public launch.** Supabase Auth limits attempts per IP address, but it sees LAMMA's server rather than each visitor, so everyone would share one limit. Supabase accepts the visitor's address in an `Sb-Forwarded-For` header, which must be switched on in the project and sent with a secret key from server code. See [IP address forwarding](https://supabase.com/docs/guides/auth/rate-limits/ip-forwarding).
