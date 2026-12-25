-- LOCAL DEVELOPMENT ONLY. Runs on `supabase start` and `supabase db reset`,
-- never on a hosted project. These brands are invented and are named so that
-- nobody can mistake them for real ones.
insert into public.brands (slug, name, name_ar, website_url, website_domain, origin_country_code, status, is_featured) values
  ('sample-atelier', 'Sample Atelier', null, 'https://atelier.example', 'atelier.example', 'EG', 'published', true),
  ('sample-street',  'Sample Street',  null, 'https://street.example',  'street.example',  'EG', 'published', true),
  ('sample-sole',    'Sample Sole',    null, 'https://sole.example',    'sole.example',    'EG', 'published', false),
  ('sample-linen',   'Sample Linen',   null, 'https://linen.example',   'linen.example',   null, 'published', false);

insert into public.brand_categories (brand_id, category_id)
select b.id, c.id from (values
  ('sample-atelier', 'women'), ('sample-atelier', 'luxury'),
  ('sample-street', 'streetwear'), ('sample-street', 'men'),
  ('sample-sole', 'sneakers'), ('sample-sole', 'sportswear'),
  ('sample-linen', 'women'), ('sample-linen', 'men')
) as v (brand, category)
join public.brands b on b.slug = v.brand
join public.product_categories c on c.slug = v.category;
