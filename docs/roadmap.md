# Roadmap

The master prompt is the source of truth for scope. This file tracks where each requirement stands.

## Phase 1: Foundation (built)

- [x] Brand tokens, fonts, logo system, core components
- [x] Schema for the whole product, with row-level security and access tests
- [x] Email and password accounts, confirmation, recovery, secure sessions
- [x] Google sign-in (written; needs credentials to test and switch on)
- [x] Skippable onboarding: interests and brands
- [x] Responsive shell in Arabic and English
- [x] Profile, photo, username, language, interests, notification choices
- [x] Follow and unfollow brands

Home, Saved, Collections and Add Product exist as pages that say plainly what is not open yet.

## Phase 2: Core shopping

- [ ] Product cards, grid and price display
- [ ] Home feed ranked by follows, interests, saves and recency
- [ ] Discover: search with Arabic normalisation, filters, sorting, categories
- [ ] Brand profiles
- [ ] Product details, outbound link, activity events
- [ ] Save, and collections: create, rename, delete, add, remove
- [ ] Admin: brands, products, categories, featured items, roles
- [ ] First real Egyptian brands, entered and checked by an administrator

## Phase 3: Adding products

- [ ] Safe fetching: address checks at every redirect, limits, per-person rate limiting
- [ ] Extraction from JSON-LD, Open Graph and basic metadata
- [ ] Preview, editing and manual entry
- [ ] Add a brand by URL, with duplicate matching and review
- [ ] Admin: extraction failures and reports
- [ ] Android web share target

## Phase 4: Mobile

- [ ] Prove iOS and Android sharing on real devices first
- [ ] Expo app on the same accounts and data
- [ ] Push notifications
- [ ] Account deletion

## Phase 5: Data and discovery

- [ ] Authorised merchant feeds and synchronisation
- [ ] Verified new-arrival, price and availability updates
- [ ] Better recommendations

## Phase 6: Business

- [ ] Merchant dashboard, affiliate tracking, partnerships, premium features
