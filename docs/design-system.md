# Design system

## The idea

LAMMA's symbol is an open frame, a stroke that sweeps in to join it, and a star. The star is the find that completes your collection, so it is the interface's one recurring gesture: **a lit star means "part of your LAMMA".** It marks saved products, followed brands, chosen interests and the current page. Do not use it as decoration.

## Tokens

Defined in `apps/web/src/app/globals.css`. Components use the utilities in the first column and never raw hex values.

| Utility | Value | Use |
| --- | --- | --- |
| `background` | Warm Ivory `#F7F5EF` | Page canvas |
| `surface`, `surface-muted` | `#FFFEFB`, Sage Mist at 45% | Inputs; quiet panels and fallbacks |
| `text`, `text-muted` | Soft Black `#242824`, `#596159` | Body; secondary text |
| `brand`, `on-brand` | Deep Forest `#183C35`, Ivory | Primary actions and selected states |
| `accent` | Electric Lime `#D8F36A` | The star, and actions on forest. Never text on ivory |
| `line` | Sage Mist `#D9DFD5` | Dividers |
| `control` | `#7F8A80` | Outlines of inputs and buttons, which need 3:1 contrast |
| `danger`, `success` | `#9B2F22`, `#2B6A4D` | Feedback, always with words |

Radii are 4px for media and 8px for controls. There are no shadows; layers are separated by a line.

## Type

| Role | English | Arabic |
| --- | --- | --- |
| Display (`display` with `text-display` or `text-title`) | Sora 600 | IBM Plex Sans Arabic 600 |
| Everything else | Manrope | IBM Plex Sans Arabic |

The switch is automatic through `:lang()`. Arabic gets taller lines and no letter-spacing, which would break its joined letters.

## Logo

Geometry lives in `packages/core/src/brand.ts`, and `pnpm brand:build` exports SVG and PNG files to `apps/web/public/brand`.

- **Versions:** symbol, English wordmark, Arabic wordmark, and horizontal, stacked and bilingual lockups, each in light, dark and mono.
- **Clear space:** at least the height of the star on every side.
- **Minimum size:** symbol 20px high, English wordmark 12px high, Arabic wordmark 24px high. Below that, use the app icon.
- **Direction:** never mirror the symbol in Arabic layouts.
- **Spelling:** the Arabic name is لَمّة, with fatha and shadda. The brand board's Arabic drawings are misspelled and were not used.

## Components

| Component | Notes |
| --- | --- |
| `Button`, `ButtonLink` | `primary`, `secondary`, `quiet`, `danger`, and `onDark` and `outlineOnDark` for forest. One primary action per view |
| `SubmitButton` | Shows progress and blocks repeat submissions |
| `TextField` | Label, hint, error and password reveal. Email, password and username stay left to right |
| `Notice` | Outcome of an action. `danger` interrupts screen readers; the others wait |
| `EmptyState`, `ErrorView`, `PageSkeleton` | Every list needs all three |
| `Star` | `lit` or outline |
| `BrandLogo`, `Avatar` | The real image, or a neutral stand-in. Never invent a logo for a real brand |
| `ProductCard`, `StoreCard` | 4:5 photo, brand, title, price, save. Both are a `CardFrame`, in four sizes: `cover`, `large`, `medium`, `small` |
| `ProductGrid` | Even rows, for comparing: search results, Saved, new arrivals |
| `SpreadList`, `CoverList` | Rows that change shape, for browsing: Home and brand pages. `CoverList` opens with a cover. The layouts are in `spreads.ts`, and never change the order |
| `BrandHero`, `BrandFeature` | A brand is the one thing shown on a forest band: its own page's opening, and one a visit on Home |
| `MoodBoard`, `CollectionCover` | A collection: photos pinned close together on sage. Neither needs an owner, so a shared page can use them |
| `FilterTabs` | One choice out of a few, kept in the address |
| `ProductImage` | Fills the frame with tall photos, shows square and wide ones whole, and has a neutral fallback |
| `PriceTag` | Handles missing, reduced and old prices. Never format a price by hand |
| `BrandGrid`, `CollectionCard` | Covers are made from real products |
| `FilterBar` | Search, filters, sorting and removable summaries, kept in the address |
| `Dialog` | A sheet on phones, centred above that. Use it for short tasks and for confirming a deletion |
| `useLibrary().notify` | A short message with an optional Undo |

## Rules for both directions

- Use logical utilities (`ms-`, `pe-`, `start-`, `end-`). The one exception is artwork made from the symbol.
- Wrap names that may be in either script in `<bdi>`.
- Flip directional icons with `rtl:-scale-x-100`. Do not flip logos or product images.
- Add every string to both files in `src/messages`. A unit test compares them.

## Motion

Movement lasts 150 to 320ms and only confirms something the shopper did. Under reduced-motion settings it is effectively off.
