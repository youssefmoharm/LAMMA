// Written by `pnpm db:types` from the database itself. Change a migration instead.
import type { ColumnType } from "kysely";

/** Filled in by the database when left out. */
type Default<T> = ColumnType<T, T | undefined, T>;
/** Always worked out by the database. */
type Computed<T> = ColumnType<T, never, never>;

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole = "moderator" | "admin";
export type Availability = "unknown" | "in_stock" | "out_of_stock";
export type BrandListing = "private" | "public" | "held";
export type NotificationType = "new_product" | "new_collection" | "price_change" | "unavailable" | "promotion";
export type ProductEventType = "view" | "outbound_click" | "share";
export type RecordStatus = "pending" | "published" | "rejected" | "archived";
export type SourceType = "user_submitted" | "merchant_feed" | "public_metadata" | "admin" | "merchant";
export type SubmissionStatus = "received" | "extracted" | "partial" | "unsupported" | "failed";
export type VerificationStatus = "unverified" | "verified";

export interface BrandCard {
  id: string | null;
  slug: string | null;
  name: string | null;
  name_ar: string | null;
  logo: string | null;
  origin_country_code: string | null;
  verification: VerificationStatus | null;
  product_count: number | null;
  covers: string[] | null;
  is_followed: boolean | null;
}

export interface ProductCard {
  id: string | null;
  title: string | null;
  photo: string | null;
  price: number | null;
  original_price: number | null;
  currency_code: string | null;
  availability: Availability | null;
  last_verified_at: Date | null;
  is_new: boolean | null;
  brand_id: string | null;
  brand_slug: string | null;
  brand_name: string | null;
  brand_name_ar: string | null;
  merchant_name: string | null;
  is_listed: boolean | null;
  is_saved: boolean | null;
  is_personal: boolean | null;
}

export interface Tables {
  affiliate_clicks: {
    id: Default<string>;
    integration_id: string;
    product_id: string | null;
    user_id: string | null;
    created_at: Default<Date>;
  };
  brand_categories: {
    brand_id: string;
    category_id: string;
  };
  brand_logos: {
    brand_id: string;
    id: Default<string>;
    photo: Buffer;
  };
  brand_reviews: {
    id: Default<string>;
    brand_id: string;
    reviewer_id: string | null;
    decision: string;
    reviewed_at: Default<Date>;
  };
  brand_sources: {
    id: Default<string>;
    brand_id: string;
    source: SourceType;
    source_url: string | null;
    retrieved_at: Default<Date>;
  };
  brands: {
    id: Default<string>;
    slug: string;
    name: string;
    name_ar: string | null;
    description_en: string | null;
    description_ar: string | null;
    website_url: string | null;
    website_domain: string | null;
    origin_country_code: string | null;
    status: Default<RecordStatus>;
    verification: Default<VerificationStatus>;
    is_featured: Default<boolean>;
    submitted_by: string | null;
    created_at: Default<Date>;
    updated_at: Default<Date>;
    search_text: Computed<string | null>;
    listing: Default<BrandListing>;
    name_confirmed: Default<boolean>;
    auto_listed_at: Date | null;
  };
  collection_products: {
    collection_id: string;
    user_id: string;
    product_id: string;
    created_at: Default<Date>;
  };
  collections: {
    id: Default<string>;
    user_id: string;
    name: string;
    created_at: Default<Date>;
    updated_at: Default<Date>;
  };
  countries: {
    code: string;
    name_en: string;
    name_ar: string;
    currency_code: string;
    is_market: Default<boolean>;
  };
  distinct_products: {
    first_id: string;
    second_id: string;
    reviewer_id: string | null;
    reviewed_at: Default<Date>;
  };
  merchant_integrations: {
    id: Default<string>;
    merchant_id: string;
    kind: string;
    endpoint_url: string | null;
    secret_name: string | null;
    is_active: Default<boolean>;
    authorised_at: Date | null;
    created_at: Default<Date>;
  };
  merchants: {
    id: Default<string>;
    name: string;
    domain: string;
    country_code: string | null;
    verification: Default<VerificationStatus>;
    created_at: Default<Date>;
    updated_at: Default<Date>;
  };
  notifications: {
    id: Default<string>;
    user_id: string;
    type: NotificationType;
    brand_id: string | null;
    product_id: string | null;
    observation_id: string | null;
    read_at: Date | null;
    created_at: Default<Date>;
  };
  product_categories: {
    id: Default<string>;
    slug: string;
    parent_id: string | null;
    name_en: string;
    name_ar: string;
    sort_order: Default<number>;
    is_interest: Default<boolean>;
  };
  product_category_links: {
    product_id: string;
    category_id: string;
  };
  product_events: {
    id: Computed<number>;
    user_id: string;
    product_id: string;
    event: ProductEventType;
    created_at: Default<Date>;
  };
  product_images: {
    id: Default<string>;
    product_id: string;
    url: string;
    position: Default<number>;
    width: number | null;
    height: number | null;
  };
  product_observations: {
    id: Default<string>;
    product_id: string;
    product_source_id: string;
    price: number | null;
    currency_code: string | null;
    availability: Default<Availability>;
    observed_at: Default<Date>;
  };
  product_sources: {
    id: Default<string>;
    product_id: string;
    source: SourceType;
    source_url: string | null;
    payload: Json | null;
    retrieved_at: Default<Date>;
  };
  product_variants: {
    id: Default<string>;
    product_id: string;
    label: string;
    size: string | null;
    color: string | null;
    availability: Default<Availability>;
  };
  products: {
    id: Default<string>;
    brand_id: string | null;
    merchant_id: string;
    title: string | null;
    description: string | null;
    product_url: string;
    canonical_url: string;
    price: number | null;
    original_price: number | null;
    currency_code: string | null;
    availability: Default<Availability>;
    source: SourceType;
    status: Default<RecordStatus>;
    is_featured: Default<boolean>;
    last_verified_at: Date | null;
    submitted_by: string | null;
    created_at: Default<Date>;
    updated_at: Default<Date>;
    published_at: Date | null;
    search_text: Default<string>;
    released_at: Date | null;
  };
  reports: {
    id: Default<string>;
    reporter_id: string | null;
    brand_id: string | null;
    product_id: string | null;
    reason: string;
    details: string | null;
    resolved_at: Date | null;
    created_at: Default<Date>;
  };
  saved_products: {
    user_id: string;
    product_id: string;
    custom_title: string | null;
    custom_image_url: string | null;
    custom_price: number | null;
    custom_currency_code: string | null;
    custom_brand_name: string | null;
    custom_category_id: string | null;
    note: string | null;
    created_at: Default<Date>;
    updated_at: Default<Date>;
    custom_url: string | null;
    custom_description: string | null;
    custom_brand_id: string | null;
    custom_price_at: Date | null;
  };
  url_submissions: {
    id: Default<string>;
    user_id: string;
    submitted_url: string;
    channel: string;
    status: Default<SubmissionStatus>;
    failure_reason: string | null;
    product_id: string | null;
    created_at: Default<Date>;
    kind: Default<string>;
    domain: Default<string>;
    canonical_url: string | null;
    final_url: string | null;
    extracted: Json | null;
    details: Json | null;
    details_at: Date | null;
  };
  user_avatars: {
    user_id: string;
    id: Default<string>;
    photo: Buffer;
  };
  user_followed_brands: {
    user_id: string;
    brand_id: string;
    created_at: Default<Date>;
  };
  user_interests: {
    user_id: string;
    category_id: string;
    created_at: Default<Date>;
  };
  user_preferences: {
    user_id: string;
    notify_new_products: Default<boolean>;
    notify_price_changes: Default<boolean>;
    notify_availability: Default<boolean>;
    notify_promotions: Default<boolean>;
    updated_at: Default<Date>;
  };
  user_profiles: {
    id: string;
    username: string | null;
    display_name: string | null;
    locale: Default<string>;
    country_code: Default<string>;
    onboarded_at: Date | null;
    created_at: Default<Date>;
    updated_at: Default<Date>;
    shop_for: string | null;
  };
  user_roles: {
    user_id: string;
    role: AppRole;
    granted_at: Default<Date>;
  };
}

/** Every argument may be null: it is up to the function what that means. */
export interface Functions {
  add_submission_photo: {
    args: { p_id: string | null; p_url: string | null };
    returns: number;
  };
  admin_archive_product: {
    args: { p_product: string | null };
    returns: void;
  };
  admin_brand_queue: {
    args: { p_limit?: number | null };
    returns: { id: string; slug: string; name: string; name_ar: string; website_url: string; is_public: boolean; verification: VerificationStatus; name_confirmed: boolean; followers: number; created_at: Date; same_name: string[] }[];
  };
  admin_brand_reviews: {
    args: { p_brand: string | null };
    returns: { decision: string; reviewer: string; reviewed_at: Date }[];
  };
  admin_duplicates: {
    args: { p_limit?: number | null };
    returns: { first_id: string; second_id: string; reason: string }[];
  };
  admin_failed_links: {
    args: Record<never, never>;
    returns: { domain: string; reason: string; attempts: number; last_at: Date }[];
  };
  admin_keep_both: {
    args: { p_one: string | null; p_other: string | null };
    returns: void;
  };
  admin_list_staff: {
    args: Record<never, never>;
    returns: { user_id: string; email: string; role: AppRole; granted_at: Date }[];
  };
  admin_merge_products: {
    args: { p_keep: string | null; p_drop: string | null };
    returns: void;
  };
  admin_overview: {
    args: Record<never, never>;
    returns: Json;
  };
  admin_record_reading: {
    args: { p_product: string | null; p_price: number | null; p_original: number | null; p_currency: string | null; p_availability: Availability | null };
    returns: string;
  };
  admin_reports: {
    args: Record<never, never>;
    returns: { id: string; reason: string; details: string; created_at: Date; kind: string; target_id: string; target_name: string }[];
  };
  admin_resolve_report: {
    args: { p_id: string | null };
    returns: void;
  };
  admin_review_brand: {
    args: { p_brand: string | null; p_decision: string | null };
    returns: void;
  };
  admin_review_counts: {
    args: Record<never, never>;
    returns: { brands: number; duplicates: number }[];
  };
  admin_save_brand: {
    args: { p: Json | null; p_logo?: Buffer | null };
    returns: string;
  };
  admin_save_category: {
    args: { p: Json | null };
    returns: string;
  };
  admin_save_product: {
    args: { p: Json | null };
    returns: string;
  };
  admin_set_role: {
    args: { p_email: string | null; p_role: AppRole | null; p_grant: boolean | null };
    returns: void;
  };
  begin_submission: {
    args: { p_url: string | null; p_canonical: string | null; p_channel: string | null; p_kind: string | null };
    returns: string;
  };
  complete_onboarding: {
    args: { p_category_ids: string[] | null; p_brand_ids: string[] | null };
    returns: void;
  };
  discover_brands: {
    args: Record<never, never>;
    returns: { id: string; slug: string; name: string; name_ar: string; website_url: string; origin_country_code: string; has_products: boolean }[];
  };
  find_brand: {
    args: { p_domain: string | null };
    returns: { id: string; status: RecordStatus; slug: string; name: string }[];
  };
  finish_submission: {
    args: { p_id: string | null; p_status: SubmissionStatus | null; p_reason: string | null; p_extracted: Json | null; p_canonical?: string | null; p_final?: string | null };
    returns: void;
  };
  home_feed: {
    args: { p_at?: Date | null; p_limit?: number | null };
    returns: ProductCard[];
  };
  list_brands: {
    args: { p_query?: string | null; p_category?: string | null; p_origin?: string | null; p_limit?: number | null };
    returns: BrandCard[];
  };
  my_brand_stores: {
    args: Record<never, never>;
    returns: { id: string; slug: string; name: string; name_ar: string; website_url: string; domain: string }[];
  };
  my_brands: {
    args: { p_limit?: number | null };
    returns: BrandCard[];
  };
  my_collections: {
    args: { p_id?: string | null };
    returns: { id: string; name: string; item_count: number; covers: string[] }[];
  };
  my_pending_brands: {
    args: Record<never, never>;
    returns: { id: string; name: string; domain: string }[];
  };
  my_saved: {
    args: { p_query?: string | null; p_brand?: string | null; p_category?: string | null; p_collection?: string | null; p_sort?: string | null; p_limit?: number | null };
    returns: ProductCard[];
  };
  my_saved_facets: {
    args: Record<never, never>;
    returns: { kind: string; id: string; name: string; name_ar: string; item_count: number }[];
  };
  my_saved_links: {
    args: { p_urls: string[] | null };
    returns: { id: string; canonical_url: string }[];
  };
  my_shop_for: {
    args: Record<never, never>;
    returns: string;
  };
  popular_brands: {
    args: { p_limit?: number | null };
    returns: BrandCard[];
  };
  popular_products: {
    args: { p_limit?: number | null };
    returns: ProductCard[];
  };
  save_submission: {
    args: { p_id: string | null; p: Json | null };
    returns: string;
  };
  search_products: {
    args: { p_query?: string | null; p_category?: string | null; p_brand?: string | null; p_origin?: string | null; p_min_price?: number | null; p_max_price?: number | null; p_currency?: string | null; p_new_only?: boolean | null; p_sort?: string | null; p_limit?: number | null };
    returns: ProductCard[];
  };
  shop_categories: {
    args: Record<never, never>;
    returns: { id: string; slug: string; name_en: string; name_ar: string; cover: string }[];
  };
  submit_brand: {
    args: { p_id: string | null; p_name: string | null };
    returns: RecordStatus;
  };
  suggested_brands: {
    args: { p_limit?: number | null };
    returns: BrandCard[];
  };
}
