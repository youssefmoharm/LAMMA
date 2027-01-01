# Architecture

## Shape

The browser talks only to Next.js, and Next.js talks to Postgres as the signed-in shopper. Nothing in the browser can reach the database, and the session cookie is `httpOnly`. The database is plain Postgres. It is hosted on Neon, and nothing in it depends on Neon.

The app logs in as `lamma_app`, which can reach only the `accounts` schema. For everything else, `src/lib/database.ts` opens a transaction, switches to `lamma_shopper` or `lamma_visitor`, and sets who is asking. Row-level security reads that. The owner's login, which could bypass it, is used only for migrations and never given to the app.

`src/proxy.ts` refreshes the session and resolves the language on each page request. Its redirects are a convenience. Each section listed in `src/lib/sections.ts` checks the session again in its own layout (`MembersOnly`), and the database has the final say.

## Decisions

**Sign-in is part of the app.** Better Auth runs inside Next.js and keeps accounts in the `accounts` schema. Shoppers' roles cannot read that schema. Only Google's return address is public. The rest of its web interface is closed, and the forms call it from the server, so its own limits do not apply and `src/lib/auth/limits.ts` counts tries instead.

**An unconfirmed address belongs to nobody.** Signing up again, or arriving with Google, replaces an account that was never confirmed. Someone cannot reserve another person's address with a password of their own.

**Account photos and brand logos live in the database.** They are redrawn as WebP at 320 pixels before they are stored, which removes location and other hidden data. They are small enough not to need a separate file store.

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

**Who sees a brand is one rule.** `private.can_view_brand`: everyone for a public brand, only the people who follow it or sent its site for a private or held one, and staff. An archived brand is gone for everyone, and its products go with it, except from the library of whoever saved them. Row-level security, the lists, the cards and any page opened by address all use it.

**A brand goes public by itself, and staff look afterwards.** It needs three followers with confirmed accounts at least a day old and different mailboxes, a name stated by its own site, and no other brand of that name that is public, held or taken down. `brands.auto_listed_at` records that no person decided it, and the brand list for staff says so until someone verifies the brand. This slows fake accounts down. It does not stop somebody with three real mailboxes and a day's patience.

**One site is one brand, one platform is not.** `private.site_base` drops only first labels such as `shop.` or `eg.`, so `x.platform.com` never belongs to `platform.com`, listed or not. `src/lib/links/sites.ts` also refuses the platforms' own addresses and public endings such as `com.eg`.

**A pasted link is a claim, not a fact.** Shoppers call the database with their own rights, so what LAMMA's server read for them could also be forged. Those details are stored as personal ones, visible only to that shopper. The shared product stays untitled and pending until staff check it. Staff see what was sent as a suggestion.

**Limits come before the request.** `begin_submission` counts a link against the person and the site before anything is fetched: 20 links in 10 minutes and 100 a day for each person, 30 a minute for each site. Saving a live store product counts the same way, before the store is asked. Photo links and short links are counted by `src/lib/links/limits.ts`: 30 in 10 minutes for each person, whether or not they work. So are views and store visits: 100 of each in 10 minutes and 500 a day, and the rest are not recorded. `src/lib/limits.ts` only counts. Each feature keeps its own numbers beside it, so a new limit does not touch the others.

**Store pages are fetched carefully.** `src/lib/links/safe-fetch.ts` allows https only, checks every redirect, and connects only to the public address it has just looked up, so a name cannot change its answer in between. Time and unpacked size are limited. LAMMA names itself, follows `robots.txt`, takes a refusal as final, and never reads social posts.

**Photos pass through LAMMA.** `/photo/[key]` takes the id of a stored photo, never an address, so it is not an open proxy. The database decides who may see it. The photo is decoded, resized to one of four widths and re-encoded, so nothing else in the file reaches a browser. Fetching and redrawing is limited to 600 photos in 10 minutes for each person and 3,000 for each network, because many people share one address on a phone network. Past that the answer is 429, which no cache keeps. Copies that a browser or the CDN already has do not count.

**Sharing never fetches by itself.** Another app can open the add page with a link in it. The shopper still presses the button.

**Followed brands are read live, not copied.** Home asks each followed brand's store for its products through the catalogue that Shopify stores publish for shopping apps (`src/lib/stores/catalogue.ts`). Shopify's rules let an app show those products, keep prices for ten minutes, and not build a lasting copy, so pages are cached for ten minutes and nothing reaches the database until a shopper saves something. It works for a brand nobody has reviewed yet, for its followers only.

**No catalogue means a link, not scraping.** A brand whose site offers no catalogue shows as a link to that site. LC Waikiki's terms forbid commercial copying, so its products need the company's permission or a partner feed.

**Stores can see who is asking.** Each request names `/agent-profile.json`, which says that LAMMA only searches catalogues. Requests are not signed: a signature from an address that is not registered with Shopify is refused (401), while an unsigned one is answered at the lowest limits. The stores' own guidance asks for signatures, so register LAMMA with Shopify (Web Bot Auth) before traffic grows.

**Men's or women's is what the store says.** The title decides, then the store's own tags and sections. A product that says neither appears under "Everything" only.

**Leaving takes the person and leaves the catalogue.** Deleting an account is one transaction in the database, whichever way it starts. Foreign keys delete the library, profile, activity, links and sessions, and three triggers on `accounts.users` handle what is left, each with one job:

| What | On deletion |
| --- | --- |
| Suggestions sent with a link | Deleted |
| A page only they sent, that staff never touched | Deleted. It was never part of the catalogue |
| Other products and all brands | Kept, without who added them, under the plain link instead of the pasted one |
| A brand name only they typed, that nobody else follows | Replaced by the site's address |
| Reports | The reason is kept. The words and the reporter are not |

The password is asked for again. An account without one signs in with Google again, and has ten minutes. The last administrator cannot leave.

**The privacy page describes the code.** Change `legal` in both message files, and the date on the page, with any change to what is stored, who can see it, where it is hosted, or how long backups last. It states Neon's six hours of history, so a longer history or a `pg_dump` copy kept somewhere needs a new sentence first.

**Discover, brands and products open without an account.** Anything personal asks the visitor to join and brings them back to the same page. The database is asked as `lamma_visitor`, so a page is public exactly when its brand and product are. What a shopper added for themselves, and brands only their followers see, answer 404 like something that does not exist, and Share gives the store's own link instead.

**A collection is private until its owner makes a link.** The link is a row in `collection_shares` with a random key, and `/shared/[key]` is the only way in. Stopping deletes the row, so an old link never works again, and deleting the collection or the account deletes it too. Everybody who holds the link sees the same page. One function, `private.collection_items`, decides what that is: products LAMMA shows to everybody, and, only if the owner says so, the ones they added by link. Those appear apart from the rest, marked as not checked, with the plain store link and without the owner's price, description or note. Private brands and anything staff took down never show, and the owner is told how many are left out. The page never names the owner. It is not indexed, its sharing picture only ever uses LAMMA's own photos, and the key must stay out of logs and visit counts.

**Only the id in a product's address counts.** The words before it come from the public title, and the canonical link names the one real spelling. Personal products have no words, because the title is the shopper's own.

**A missing page is decided before anything is sent.** A page behind a `loading.tsx` has already answered 200 when it finds nothing, so the layouts of `product/[id]` and `brand/[slug]` look first. They skip this when the app itself asks, or every link on screen would cost a query. Do not add a `loading.tsx` above them.

**Search engines are told what the page says, no more.** The structured data leaves out a price older than 14 days and stock nobody checked. Filtered lists are not indexed, except one category at a time. `/sitemap.xml` is read as a visitor and kept for an hour.

**A shared product has a picture of its own.** `/photo/share/[id]` draws the shop's photo beside LAMMA's mark, as a JPEG and without a price, because chats keep pictures for months. It is limited to 300 in 10 minutes for each network, and caches answer most requests.

**List state lives in the address.** Search, filters and length survive opening a product and going back.

## Known limits

- Visits without an account wake the database, so crawlers use up some of Neon's free hours. Public pages are not cached yet.
- The site map lists the newest 20,000 products.
- A shared collection cannot be reported yet. Staff can take down what LAMMA lists, and rejecting a product somebody added removes it from every link, but a collection's name has no review.
- Visitors are not counted, so staff see store visits by signed-in shoppers only.
- Photos are fetched from the store when a cache does not have them. They are not stored, so a photo disappears when the store removes it. Account photos and brand logos come from the database and are not limited.
- Pages that build their content in the browser often give no details. The shopper types them in.
- Lists stop at 240 items and ask the shopper to search or filter.
- Google sign-in is tested against a stand-in for Google, not the real one, because that needs credentials. Its button stays hidden until they are set.
- The content security policy blocks framing, plugins and base-tag changes. It does not yet restrict scripts, which needs per-request nonces and would stop public pages from being prerendered.
- The legal pages name nobody until `apps/web/src/features/legal/operator.ts` is filled in.
- Neither legal page has been read by a lawyer. Egypt's data protection law (151 of 2020) may also ask for a licence or a permit to store data abroad.
- Downloading a copy of your data has no limit on tries. It needs a session and is one query.
- Signing a device out from elsewhere, for example by changing the password, can take up to five minutes to reach it. Sessions are checked against the database that often.
- Neon's free plan gives 100 compute hours a month, about 13 hours of activity a day at the smallest size. Past that, the database stops until the next month and nothing is deleted. It also allows 1 GB of data and 5 GB of traffic a month. It sleeps after five idle minutes, so the first visit after a quiet spell is slower.
- Neon's free plan can go back only six hours. Take a separate copy with `pg_dump` before anything risky.
- Vercel's free plan is for non-commercial use. Earning money from LAMMA needs a paid plan or another host.
- Try limits trust the visitor address in `X-Forwarded-For`. Vercel sets it itself. Another host must do the same, or a visitor could choose their own.
