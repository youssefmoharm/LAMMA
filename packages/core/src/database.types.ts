
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "affiliate_clicks": {
                  Row: {
                    "created_at": string,"id": string,"integration_id": string,"product_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"integration_id": string,"product_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"integration_id"?: string,"product_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "affiliate_clicks_integration_id_fkey"
      columns: ["integration_id"]
isOneToOne: false
      referencedRelation: "merchant_integrations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "affiliate_clicks_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_categories": {
                  Row: {
                    "brand_id": string,"category_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"category_id": string
                  }
                  Update: {
                    "brand_id"?: string,"category_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_categories_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_categories_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_sources": {
                  Row: {
                    "brand_id": string,"id": string,"retrieved_at": string,"source": Database["public"]['Enums']["source_type"],"source_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"id"?: string,"retrieved_at"?: string,"source": Database["public"]['Enums']["source_type"],"source_url"?: string | null
                  }
                  Update: {
                    "brand_id"?: string,"id"?: string,"retrieved_at"?: string,"source"?: Database["public"]['Enums']["source_type"],"source_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_sources_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "created_at": string,"description_ar": string | null,"description_en": string | null,"id": string,"is_featured": boolean,"logo_path": string | null,"name": string,"name_ar": string | null,"origin_country_code": string | null,"search_text": string | null,"slug": string,"status": Database["public"]['Enums']["record_status"],"submitted_by": string | null,"updated_at": string,"verification": Database["public"]['Enums']["verification_status"],"website_domain": string | null,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description_ar"?: string | null,"description_en"?: string | null,"id"?: string,"is_featured"?: boolean,"logo_path"?: string | null,"name": string,"name_ar"?: string | null,"origin_country_code"?: string | null,"search_text"?: never,"slug": string,"status"?: Database["public"]['Enums']["record_status"],"submitted_by"?: string | null,"updated_at"?: string,"verification"?: Database["public"]['Enums']["verification_status"],"website_domain"?: string | null,"website_url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"description_ar"?: string | null,"description_en"?: string | null,"id"?: string,"is_featured"?: boolean,"logo_path"?: string | null,"name"?: string,"name_ar"?: string | null,"origin_country_code"?: string | null,"search_text"?: never,"slug"?: string,"status"?: Database["public"]['Enums']["record_status"],"submitted_by"?: string | null,"updated_at"?: string,"verification"?: Database["public"]['Enums']["verification_status"],"website_domain"?: string | null,"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "brands_origin_country_code_fkey"
      columns: ["origin_country_code"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["code"]
    }
                  ]
                },"collection_products": {
                  Row: {
                    "collection_id": string,"created_at": string,"product_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"created_at"?: string,"product_id": string,"user_id": string
                  }
                  Update: {
                    "collection_id"?: string,"created_at"?: string,"product_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_products_collection_id_user_id_fkey"
      columns: ["collection_id","user_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "collection_products_user_id_product_id_fkey"
      columns: ["user_id","product_id"]
isOneToOne: false
      referencedRelation: "saved_products"
      referencedColumns: ["user_id","product_id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"countries": {
                  Row: {
                    "code": string,"currency_code": string,"is_market": boolean,"name_ar": string,"name_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"currency_code": string,"is_market"?: boolean,"name_ar": string,"name_en": string
                  }
                  Update: {
                    "code"?: string,"currency_code"?: string,"is_market"?: boolean,"name_ar"?: string,"name_en"?: string
                  }
                  Relationships: [
                    
                  ]
                },"merchant_integrations": {
                  Row: {
                    "authorised_at": string | null,"created_at": string,"endpoint_url": string | null,"id": string,"is_active": boolean,"kind": string,"merchant_id": string,"secret_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "authorised_at"?: string | null,"created_at"?: string,"endpoint_url"?: string | null,"id"?: string,"is_active"?: boolean,"kind": string,"merchant_id": string,"secret_name"?: string | null
                  }
                  Update: {
                    "authorised_at"?: string | null,"created_at"?: string,"endpoint_url"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"merchant_id"?: string,"secret_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "merchant_integrations_merchant_id_fkey"
      columns: ["merchant_id"]
isOneToOne: false
      referencedRelation: "merchants"
      referencedColumns: ["id"]
    }
                  ]
                },"merchants": {
                  Row: {
                    "country_code": string | null,"created_at": string,"domain": string,"id": string,"name": string,"updated_at": string,"verification": Database["public"]['Enums']["verification_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "country_code"?: string | null,"created_at"?: string,"domain": string,"id"?: string,"name": string,"updated_at"?: string,"verification"?: Database["public"]['Enums']["verification_status"]
                  }
                  Update: {
                    "country_code"?: string | null,"created_at"?: string,"domain"?: string,"id"?: string,"name"?: string,"updated_at"?: string,"verification"?: Database["public"]['Enums']["verification_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "merchants_country_code_fkey"
      columns: ["country_code"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["code"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "brand_id": string | null,"created_at": string,"id": string,"observation_id": string | null,"product_id": string | null,"read_at": string | null,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"created_at"?: string,"id"?: string,"observation_id"?: string | null,"product_id"?: string | null,"read_at"?: string | null,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  Update: {
                    "brand_id"?: string | null,"created_at"?: string,"id"?: string,"observation_id"?: string | null,"product_id"?: string | null,"read_at"?: string | null,"type"?: Database["public"]['Enums']["notification_type"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_observation_id_fkey"
      columns: ["observation_id"]
isOneToOne: false
      referencedRelation: "product_observations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_categories": {
                  Row: {
                    "id": string,"is_interest": boolean,"name_ar": string,"name_en": string,"parent_id": string | null,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"is_interest"?: boolean,"name_ar": string,"name_en": string,"parent_id"?: string | null,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "id"?: string,"is_interest"?: boolean,"name_ar"?: string,"name_en"?: string,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"product_category_links": {
                  Row: {
                    "category_id": string,"product_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"product_id": string
                  }
                  Update: {
                    "category_id"?: string,"product_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_category_links_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_category_links_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_events": {
                  Row: {
                    "created_at": string,"event": Database["public"]['Enums']["product_event_type"],"id": number,"product_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event": Database["public"]['Enums']["product_event_type"],"id"?: never,"product_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event"?: Database["public"]['Enums']["product_event_type"],"id"?: never,"product_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_events_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "height": number | null,"id": string,"position": number,"product_id": string,"url": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "height"?: number | null,"id"?: string,"position"?: number,"product_id": string,"url": string,"width"?: number | null
                  }
                  Update: {
                    "height"?: number | null,"id"?: string,"position"?: number,"product_id"?: string,"url"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_observations": {
                  Row: {
                    "availability": Database["public"]['Enums']["availability"],"currency_code": string | null,"id": string,"observed_at": string,"price": number | null,"product_id": string,"product_source_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability"?: Database["public"]['Enums']["availability"],"currency_code"?: string | null,"id"?: string,"observed_at"?: string,"price"?: number | null,"product_id": string,"product_source_id": string
                  }
                  Update: {
                    "availability"?: Database["public"]['Enums']["availability"],"currency_code"?: string | null,"id"?: string,"observed_at"?: string,"price"?: number | null,"product_id"?: string,"product_source_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_observations_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_observations_product_source_id_fkey"
      columns: ["product_source_id"]
isOneToOne: false
      referencedRelation: "product_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"product_sources": {
                  Row: {
                    "id": string,"payload": Json | null,"product_id": string,"retrieved_at": string,"source": Database["public"]['Enums']["source_type"],"source_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"payload"?: Json | null,"product_id": string,"retrieved_at"?: string,"source": Database["public"]['Enums']["source_type"],"source_url"?: string | null
                  }
                  Update: {
                    "id"?: string,"payload"?: Json | null,"product_id"?: string,"retrieved_at"?: string,"source"?: Database["public"]['Enums']["source_type"],"source_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_sources_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "availability": Database["public"]['Enums']["availability"],"color": string | null,"id": string,"label": string,"product_id": string,"size": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "availability"?: Database["public"]['Enums']["availability"],"color"?: string | null,"id"?: string,"label": string,"product_id": string,"size"?: string | null
                  }
                  Update: {
                    "availability"?: Database["public"]['Enums']["availability"],"color"?: string | null,"id"?: string,"label"?: string,"product_id"?: string,"size"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "availability": Database["public"]['Enums']["availability"],"brand_id": string | null,"canonical_url": string,"created_at": string,"currency_code": string | null,"description": string | null,"id": string,"is_featured": boolean,"last_verified_at": string | null,"merchant_id": string,"original_price": number | null,"price": number | null,"product_url": string,"published_at": string | null,"released_at": string | null,"search_text": string,"source": Database["public"]['Enums']["source_type"],"status": Database["public"]['Enums']["record_status"],"submitted_by": string | null,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability"?: Database["public"]['Enums']["availability"],"brand_id"?: string | null,"canonical_url": string,"created_at"?: string,"currency_code"?: string | null,"description"?: string | null,"id"?: string,"is_featured"?: boolean,"last_verified_at"?: string | null,"merchant_id": string,"original_price"?: number | null,"price"?: number | null,"product_url": string,"published_at"?: string | null,"released_at"?: string | null,"search_text"?: string,"source": Database["public"]['Enums']["source_type"],"status"?: Database["public"]['Enums']["record_status"],"submitted_by"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "availability"?: Database["public"]['Enums']["availability"],"brand_id"?: string | null,"canonical_url"?: string,"created_at"?: string,"currency_code"?: string | null,"description"?: string | null,"id"?: string,"is_featured"?: boolean,"last_verified_at"?: string | null,"merchant_id"?: string,"original_price"?: number | null,"price"?: number | null,"product_url"?: string,"published_at"?: string | null,"released_at"?: string | null,"search_text"?: string,"source"?: Database["public"]['Enums']["source_type"],"status"?: Database["public"]['Enums']["record_status"],"submitted_by"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_merchant_id_fkey"
      columns: ["merchant_id"]
isOneToOne: false
      referencedRelation: "merchants"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "brand_id": string | null,"created_at": string,"details": string | null,"id": string,"product_id": string | null,"reason": string,"reporter_id": string | null,"resolved_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"created_at"?: string,"details"?: string | null,"id"?: string,"product_id"?: string | null,"reason": string,"reporter_id"?: string | null,"resolved_at"?: string | null
                  }
                  Update: {
                    "brand_id"?: string | null,"created_at"?: string,"details"?: string | null,"id"?: string,"product_id"?: string | null,"reason"?: string,"reporter_id"?: string | null,"resolved_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_products": {
                  Row: {
                    "created_at": string,"custom_brand_id": string | null,"custom_brand_name": string | null,"custom_category_id": string | null,"custom_currency_code": string | null,"custom_description": string | null,"custom_image_url": string | null,"custom_price": number | null,"custom_price_at": string | null,"custom_title": string | null,"custom_url": string | null,"note": string | null,"product_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"custom_brand_id"?: string | null,"custom_brand_name"?: string | null,"custom_category_id"?: string | null,"custom_currency_code"?: string | null,"custom_description"?: string | null,"custom_image_url"?: string | null,"custom_price"?: number | null,"custom_price_at"?: string | null,"custom_title"?: string | null,"custom_url"?: string | null,"note"?: string | null,"product_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"custom_brand_id"?: string | null,"custom_brand_name"?: string | null,"custom_category_id"?: string | null,"custom_currency_code"?: string | null,"custom_description"?: string | null,"custom_image_url"?: string | null,"custom_price"?: number | null,"custom_price_at"?: string | null,"custom_title"?: string | null,"custom_url"?: string | null,"note"?: string | null,"product_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_products_custom_brand_id_fkey"
      columns: ["custom_brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_products_custom_category_id_fkey"
      columns: ["custom_category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_products_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"url_submissions": {
                  Row: {
                    "canonical_url": string | null,"channel": string,"created_at": string,"details": Json | null,"details_at": string | null,"domain": string,"extracted": Json | null,"failure_reason": string | null,"final_url": string | null,"id": string,"kind": string,"product_id": string | null,"status": Database["public"]['Enums']["submission_status"],"submitted_url": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "canonical_url"?: string | null,"channel": string,"created_at"?: string,"details"?: Json | null,"details_at"?: string | null,"domain"?: string,"extracted"?: Json | null,"failure_reason"?: string | null,"final_url"?: string | null,"id"?: string,"kind"?: string,"product_id"?: string | null,"status"?: Database["public"]['Enums']["submission_status"],"submitted_url": string,"user_id": string
                  }
                  Update: {
                    "canonical_url"?: string | null,"channel"?: string,"created_at"?: string,"details"?: Json | null,"details_at"?: string | null,"domain"?: string,"extracted"?: Json | null,"failure_reason"?: string | null,"final_url"?: string | null,"id"?: string,"kind"?: string,"product_id"?: string | null,"status"?: Database["public"]['Enums']["submission_status"],"submitted_url"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "url_submissions_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"user_followed_brands": {
                  Row: {
                    "brand_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_followed_brands_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"user_interests": {
                  Row: {
                    "category_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_interests_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"user_preferences": {
                  Row: {
                    "notify_availability": boolean,"notify_new_products": boolean,"notify_price_changes": boolean,"notify_promotions": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "notify_availability"?: boolean,"notify_new_products"?: boolean,"notify_price_changes"?: boolean,"notify_promotions"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "notify_availability"?: boolean,"notify_new_products"?: boolean,"notify_price_changes"?: boolean,"notify_promotions"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_profiles": {
                  Row: {
                    "avatar_path": string | null,"country_code": string,"created_at": string,"display_name": string | null,"id": string,"locale": string,"onboarded_at": string | null,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"country_code"?: string,"created_at"?: string,"display_name"?: string | null,"id": string,"locale"?: string,"onboarded_at"?: string | null,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "avatar_path"?: string | null,"country_code"?: string,"created_at"?: string,"display_name"?: string | null,"id"?: string,"locale"?: string,"onboarded_at"?: string | null,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_profiles_country_code_fkey"
      columns: ["country_code"]
isOneToOne: false
      referencedRelation: "countries"
      referencedColumns: ["code"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "granted_at": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_submission_photo":
{ Args: { "p_id": string,"p_url": string }; Returns: number
                           },
"admin_failed_links":
{ Args: Record<PropertyKey, never>; Returns: {
              "attempts": number,"domain": string,"last_at": string,"reason": string
            }[]
                           },
"admin_list_staff":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"granted_at": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
            }[]
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_reports":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"details": string,"id": string,"kind": string,"reason": string,"target_id": string,"target_name": string
            }[]
                           },
"admin_resolve_report":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_save_brand":
{ Args: { "p": Json }; Returns: string
                           },
"admin_save_category":
{ Args: { "p": Json }; Returns: string
                           },
"admin_save_product":
{ Args: { "p": Json }; Returns: string
                           },
"admin_set_role":
{ Args: { "p_email": string,"p_grant": boolean,"p_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"begin_submission":
{ Args: { "p_canonical": string,"p_channel": string,"p_kind": string,"p_url": string }; Returns: string
                           },
"complete_onboarding":
{ Args: { "p_brand_ids": (string)[],"p_category_ids": (string)[] }; Returns: undefined
                           },
"find_brand":
{ Args: { "p_domain": string }; Returns: {
              "id": string,"name": string,"slug": string,"status": Database["public"]['Enums']["record_status"]
            }[]
                           },
"finish_submission":
{ Args: { "p_canonical"?: string,"p_extracted": Json,"p_final"?: string,"p_id": string,"p_reason": string,"p_status": Database["public"]['Enums']["submission_status"] }; Returns: undefined
                           },
"home_feed":
{ Args: { "p_at"?: string,"p_limit"?: number }; Returns: Database["public"]['CompositeTypes']["product_card"][]
                          SetofOptions: {
        from: "*"
        to: "product_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"list_brands":
{ Args: { "p_category"?: string,"p_limit"?: number,"p_origin"?: string,"p_query"?: string }; Returns: Database["public"]['CompositeTypes']["brand_card"][]
                          SetofOptions: {
        from: "*"
        to: "brand_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"my_brands":
{ Args: { "p_limit"?: number }; Returns: Database["public"]['CompositeTypes']["brand_card"][]
                          SetofOptions: {
        from: "*"
        to: "brand_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"my_collections":
{ Args: { "p_id"?: string }; Returns: {
              "covers": (string)[],"id": string,"item_count": number,"name": string
            }[]
                           },
"my_pending_brands":
{ Args: Record<PropertyKey, never>; Returns: {
              "domain": string,"id": string,"name": string
            }[]
                           },
"my_saved":
{ Args: { "p_brand"?: string,"p_category"?: string,"p_collection"?: string,"p_limit"?: number,"p_query"?: string,"p_sort"?: string }; Returns: Database["public"]['CompositeTypes']["product_card"][]
                          SetofOptions: {
        from: "*"
        to: "product_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"my_saved_facets":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"item_count": number,"kind": string,"name": string,"name_ar": string
            }[]
                           },
"popular_brands":
{ Args: { "p_limit"?: number }; Returns: Database["public"]['CompositeTypes']["brand_card"][]
                          SetofOptions: {
        from: "*"
        to: "brand_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"popular_products":
{ Args: { "p_limit"?: number }; Returns: Database["public"]['CompositeTypes']["product_card"][]
                          SetofOptions: {
        from: "*"
        to: "product_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"save_submission":
{ Args: { "p": Json,"p_id": string }; Returns: string
                           },
"search_products":
{ Args: { "p_brand"?: string,"p_category"?: string,"p_currency"?: string,"p_limit"?: number,"p_max_price"?: number,"p_min_price"?: number,"p_new_only"?: boolean,"p_origin"?: string,"p_query"?: string,"p_sort"?: string }; Returns: Database["public"]['CompositeTypes']["product_card"][]
                          SetofOptions: {
        from: "*"
        to: "product_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"shop_categories":
{ Args: Record<PropertyKey, never>; Returns: {
              "cover": string,"id": string,"name_ar": string,"name_en": string,"slug": string
            }[]
                           },
"submit_brand":
{ Args: { "p_id": string,"p_name": string }; Returns: Database["public"]['Enums']["record_status"]
                           },
"suggested_brands":
{ Args: { "p_limit"?: number }; Returns: Database["public"]['CompositeTypes']["brand_card"][]
                          SetofOptions: {
        from: "*"
        to: "brand_card"
        isOneToOne: false
        isSetofReturn: true
      } }
          }
          Enums: {
            "app_role": "moderator"|"admin","availability": "unknown"|"in_stock"|"out_of_stock","notification_type": "new_product"|"new_collection"|"price_change"|"unavailable"|"promotion","product_event_type": "view"|"outbound_click"|"share","record_status": "pending"|"published"|"rejected"|"archived","source_type": "user_submitted"|"merchant_feed"|"public_metadata"|"admin"|"merchant","submission_status": "received"|"extracted"|"partial"|"unsupported"|"failed","verification_status": "unverified"|"verified"
          }
          CompositeTypes: {
            "brand_card": {
                        "id": string | null,"slug": string | null,"name": string | null,"name_ar": string | null,"logo_path": string | null,"origin_country_code": string | null,"verification": Database["public"]['Enums']["verification_status"] | null,"product_count": number | null,"covers": (string)[] | null,"is_followed": boolean | null
                      },"product_card": {
                        "id": string | null,"title": string | null,"photo": string | null,"price": number | null,"original_price": number | null,"currency_code": string | null,"availability": Database["public"]['Enums']["availability"] | null,"last_verified_at": string | null,"is_new": boolean | null,"brand_id": string | null,"brand_slug": string | null,"brand_name": string | null,"brand_name_ar": string | null,"merchant_name": string | null,"is_listed": boolean | null,"is_saved": boolean | null,"is_personal": boolean | null
                      }
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["moderator", "admin"],"availability": ["unknown", "in_stock", "out_of_stock"],"notification_type": ["new_product", "new_collection", "price_change", "unavailable", "promotion"],"product_event_type": ["view", "outbound_click", "share"],"record_status": ["pending", "published", "rejected", "archived"],"source_type": ["user_submitted", "merchant_feed", "public_metadata", "admin", "merchant"],"submission_status": ["received", "extracted", "partial", "unsupported", "failed"],"verification_status": ["unverified", "verified"]
          }
        }
} as const
