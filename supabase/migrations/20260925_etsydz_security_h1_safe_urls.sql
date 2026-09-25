-- ============================================================================
-- Etsydz Security Fix H-1: unsafe URL schemes in user-controlled fields.
--
-- Root cause: external link fields were validated as https-only by CLIENT
-- code only (isHttpsUrl in ProductForm / sell page). The database had no
-- scheme checks, and RLS ownership policies allow sellers to write these
-- columns directly via PostgREST. Stored values render into <a href>
-- (product cards, product detail, store pages, admin store view), so a
-- stored "javascript:<payload>" link would execute script in the
-- victim's browser (stored XSS / session theft).
--
-- Strategy (mirrors the existing cta_destination allow-list pattern):
--   * External navigation links (checkout / website / social) must be
--     NULL, empty/blank, or https://... (case-insensitive,
--     whitespace-trimmed before the scheme test, so leading spaces or
--     mixed case cannot smuggle another scheme through).
--   * Image-ish URL columns keep supporting every legitimate stored
--     format (Supabase Storage https URLs, site-relative paths, blank)
--     but reject any value carrying a non-https URI scheme, so a
--     "javascript:"/"data:"/"vbscript:" value can never be stored there.
--   * Constraints are added NOT VALID: they are enforced for all FUTURE
--     inserts/updates but never scan or rewrite existing rows, so no
--     legitimate legacy data can break the migration. Any pre-existing
--     unsafe value is neutralized at the render layer (safeUrl helper)
--     instead of being silently deleted here.
--   * To finish the job later, an operator may run:
--       VALIDATE CONSTRAINT <name> ON <table>;
--     after inspecting flagged rows, e.g.:
--       select id, external_checkout_url from public.products
--       where not public.is_safe_https_url(external_checkout_url);
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

-- Strict https-only test for external navigation links. --------------------
create or replace function public.is_safe_https_url(v text)
returns boolean
language sql
immutable
as $$
  select
    v is null
    or btrim(v) = ''
    or (
      position(chr(9) in btrim(v)) = 0
      and position(chr(10) in btrim(v)) = 0
      and position(chr(13) in btrim(v)) = 0
      and lower(btrim(v)) like 'https://%'
    );
$$;

-- Permissive test for image-ish URL columns: https URLs and schemeless
-- relative paths stay allowed; an explicit non-https URI scheme is
-- rejected, so "javascript:"/"data:"/"vbscript:" can never be stored.
-- Tab/LF/CR are rejected because browsers strip them when parsing URLs
-- ("java<TAB>script:" would otherwise become "javascript:").
create or replace function public.is_safe_image_url(v text)
returns boolean
language sql
immutable
as $$
  select
    v is null
    or btrim(v) = ''
    or (
      position(chr(9) in btrim(v)) = 0
      and position(chr(10) in btrim(v)) = 0
      and position(chr(13) in btrim(v)) = 0
      and (
        lower(btrim(v)) like 'https://%'
        or lower(btrim(v)) not similar to '[a-z][a-z0-9+.-]*:%'
      )
    );
$$;

-- products.external_checkout_url: rendered as the Buy-Now <a href>. -------
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_checkout_url_safe'
  ) then
    alter table public.products
      add constraint products_checkout_url_safe
      check (public.is_safe_https_url(external_checkout_url))
      not valid;
  end if;
end
$$;

-- sellers.website_url / facebook_url / tiktok_url: rendered as <a href>. --
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'sellers_website_url_safe'
  ) then
    alter table public.sellers
      add constraint sellers_website_url_safe
      check (public.is_safe_https_url(website_url))
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'sellers_facebook_url_safe'
  ) then
    alter table public.sellers
      add constraint sellers_facebook_url_safe
      check (public.is_safe_https_url(facebook_url))
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'sellers_tiktok_url_safe'
  ) then
    alter table public.sellers
      add constraint sellers_tiktok_url_safe
      check (public.is_safe_https_url(tiktok_url))
      not valid;
  end if;
end
$$;

-- Image-ish scalar columns: no executable scheme may be stored. -----------
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_image_url_safe'
  ) then
    alter table public.products
      add constraint products_image_url_safe
      check (public.is_safe_image_url(image_url))
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'sellers_logo_url_safe'
  ) then
    alter table public.sellers
      add constraint sellers_logo_url_safe
      check (public.is_safe_image_url(logo_url))
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'sellers_banner_url_safe'
  ) then
    alter table public.sellers
      add constraint sellers_banner_url_safe
      check (public.is_safe_image_url(banner_url))
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_avatar_url_safe'
  ) then
    alter table public.profiles
      add constraint profiles_avatar_url_safe
      check (public.is_safe_image_url(avatar_url))
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'landing_hero_image_safe'
  ) then
    alter table public.landing_pages
      add constraint landing_hero_image_safe
      check (public.is_safe_image_url(hero_image))
      not valid;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'variants_image_url_safe'
  ) then
    alter table public.product_variants
      add constraint variants_image_url_safe
      check (public.is_safe_image_url(image_url))
      not valid;
  end if;
end
$$;

-- NOTE (array columns, intentionally not constrained here): CHECK
-- expressions cannot use subqueries, so products.images[] and
-- landing_pages.gallery[] cannot be validated element-wise with a plain
-- CHECK. They are produced by the same https uploader as image_url and
-- are neutralized at the render layer (safeImageUrl helper). If
-- element-wise DB enforcement is ever required, use a trigger.
