# Roadmap

The master prompt is the source of truth for scope. This file tracks where each requirement stands.

## Phase 1: Foundation (built)

- [x] Brand tokens, fonts, logo system, core components
- [x] Schema for the whole product, with row-level security and access tests
- [x] Email and password accounts, confirmation, recovery, secure sessions
- [x] Google sign-in (tested against a stand-in; needs credentials to switch on)
- [x] Skippable onboarding: interests and brands
- [x] Responsive shell in Arabic and English
- [x] Profile, photo, username, language, interests, notification choices
- [x] Follow and unfollow brands

Home, Saved, Collections and Add Product exist as pages that say plainly what is not open yet.

## Phase 2: Core shopping (built)

- [x] Product cards, grid and price display
- [x] Home feed ranked by follows, interests, saves, activity, popularity and recency
- [x] Discover: search with Arabic normalisation, filters, sorting, categories
- [x] Brand profiles and a brand directory
- [x] Product details, outbound link, activity events
- [x] Save, and collections: create, rename, delete, add, remove
- [x] Admin: brands, products, categories, featured items, roles
- [ ] First real Egyptian brands, entered and checked by an administrator. Needs a hosted project and the founder's choice of brands

Moved, because each needs something Phase 2 does not have:

- A brand's own collections, on its profile and in Discover: Phase 5, with merchant feeds
- Sizes and colours: Phase 5. The table exists, but nobody can keep it current by hand
- Resized product photos: Phase 3, with the safe fetching it depends on

## Phase 3: Adding products (built)

- [x] Safe fetching: address checks at every redirect, limits, per-person rate limiting
- [x] Extraction from JSON-LD, Open Graph and basic metadata
- [x] Preview, editing and manual entry
- [x] Fetch, check and resize product photos
- [x] Add a brand by the URL of any page on its site, with duplicate matching. Whoever adds it has it at once, and it joins the public lists by itself once three people with confirmed accounts at least a day old follow it, its site states its name, and no public brand has that name
- [x] Admin: extraction failures and reports
- [x] Android web share target
- [x] One step: a product's page is saved right away, and corrected later if needed. A site's front page is a brand
- [x] Paste and add, a button for the bookmarks bar, an install button, and following a store from its product

Written but not yet confirmed: the Android share target needs a real phone and the live site.

Moved to later phases:

- Uploading a photo from the device: Phase 4, with the app's camera and photo library
- Posts shared from Facebook, Instagram and TikTok: their official embeds state no product, price or photo, so LAMMA still asks for the store's link
- Sharing from iPhone: Phase 4, because a website cannot receive shares there
- Sizes and colours read from a store page: Phase 5

## Move to a free database (built)

- [x] Plain Postgres in place of Supabase, hosted on Neon's free plan
- [x] Sign-in, account photos and brand logos inside the app
- [ ] The site itself on a free host, with a mail sender

## Before a public launch

- [x] Privacy policy and terms of use, in both languages
- [ ] Who is responsible for LAMMA and how to reach them, on those pages. Needs the founder

## Phase 4: Mobile

- [ ] Prove iOS and Android sharing on real devices first
- [ ] Expo app on the same accounts and data
- [ ] Photo upload from the device
- [ ] Push notifications
- [x] Account deletion, and a copy of your data (built for the web, on the account page)

## Phase 5: Data and discovery

- [x] Live products from followed brands on Shopify, men's or women's, opening on the brand's own site
- [ ] Zara, LC Waikiki and other brands without a public catalogue: needs their permission or a partner feed
- [ ] Count visits to stores from these live products
- [ ] Opening a brand's own app instead of its site
- [ ] Authorised merchant feeds and synchronisation
- [ ] Verified new-arrival, price and availability updates
- [ ] Brand collections, sizes and colours
- [ ] Better recommendations
- [x] Sharing a collection by link, which its owner can stop
- [x] Discover, brand and product pages that open without an account, with sharing pictures, a site map and structured data

## Phase 6: Business

- [ ] Admin: merchant verification and participating merchants
- [ ] Merchant dashboard, affiliate tracking, partnerships, premium features
