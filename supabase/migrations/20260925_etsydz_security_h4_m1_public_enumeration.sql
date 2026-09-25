-- ============================================================================
-- Etsydz Security Fix H-4 (M-1): public profile/seller enumeration.
--
-- Root cause: "sellers_select_public" and "profiles_select_public" both
-- used `using (true)`, so any anonymous caller could SELECT * over both
-- tables, harvesting profile roles and the seller->user_id ownership
-- linkage (RLS is row-level: a readable row exposes ALL its columns).
--
-- Fix (data minimization at the database layer):
--   1. sellers: public SELECT replaced by owner-or-admin SELECT
--      (authenticated). Owners keep full own-row access (dashboard,
--      onboarding, sell flow); admins keep full access via the
--      untouched "sellers_admin_all" policy; service_role API routes
--      bypass RLS as before. INSERT/UPDATE/DELETE policies untouched.
--   2. profiles: public SELECT replaced by own-or-admin SELECT
--      (authenticated). Own role/name checks, AuthProvider, and admin
--      reads keep working; INSERT/UPDATE/DELETE policies untouched.
--   3. New view public.public_sellers: the ONLY anon-readable seller
--      layer. Contains strictly storefront fields (no user_id, no
--      email/phone, no close_reason/reopen fields). It returns ONLY
--      approved + open stores, and carries the constant status/
--      closed_at columns so existing client eligibility filters keep
--      working unchanged. Runs as the view owner (postgres), so it is
--      independent of the tightened base-table policies; consumers must
--      query this view instead of public.sellers for public data.
--   4. New view public.public_profile_names: id + full_name only (names
--      already displayed publicly next to reviews/messages), for
--      reviewer/buyer/applicant display lookups. No role, no linkage.
--
-- Public fields after fix (and why):
--   public_sellers: id, store_name, slug, description, website_url,
--     logo_url, banner_url, store_type, facebook_url, tiktok_url
--     (store page rendering), plus status/closed_at (always
--     approved/NULL by construction; kept so existing storefront
--     eligibility filters behave identically).
--   public_profile_names: id, full_name (public display names only).
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

-- 1. Sellers: owner-or-admin SELECT only (authenticated). --------------------
drop policy if exists "sellers_select_public" on public.sellers;
drop policy if exists "sellers_select_owner_admin" on public.sellers;
create policy "sellers_select_owner_admin"
  on public.sellers for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
  );

-- 2. Profiles: own-or-admin SELECT only (authenticated, no anon). ------------
drop policy if exists "profiles_select_public" on public.profiles;
drop policy if exists "profiles_select_own_admin" on public.profiles;
create policy "profiles_select_own_admin"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
  );

-- 3. Public-safe seller storefront view (owner-run, RLS-independent). --------
create or replace view public.public_sellers as
  select
    s.id,
    s.store_name,
    s.slug,
    s.description,
    s.website_url,
    s.logo_url,
    s.banner_url,
    s.store_type,
    s.facebook_url,
    s.tiktok_url,
    s.status,
    s.closed_at
  from public.sellers as s
  where s.status = 'approved'
    and s.closed_at is null;

grant select on public.public_sellers to anon, authenticated;

-- 4. Public-safe profile display names (id + full_name only). ----------------
create or replace view public.public_profile_names as
  select
    p.id,
    p.full_name
  from public.profiles as p;

grant select on public.public_profile_names to anon, authenticated;
