-- ============================================================================
-- Etsydz initial database schema
-- Marketplace / discovery platform (no payments, no payouts)
-- Run this file once in Supabase Dashboard > SQL Editor (as postgres).
-- Safe to re-run: tables/policies/triggers use IF NOT EXISTS / DROP IF EXISTS.
-- JavaScript-only project: no backend code changes required.
-- ============================================================================

-- 0. Extensions ---------------------------------------------------------------
create extension if not exists pgcrypto;

-- 1. Tables -------------------------------------------------------------------

-- 1.1 profiles: one row per auth user. id references auth.users(id).
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  role text not null default 'buyer'
    check (role in ('buyer', 'seller', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.2 sellers: store owned by exactly one user.
create table if not exists public.sellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  store_name text not null,
  slug text not null unique,
  description text,
  logo_url text,
  banner_url text,
  website_url text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'suspended', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.3 categories: managed by admins only (trilingual names).
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_fr text not null,
  name_en text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

-- 1.4 products: digital goods discovered on Etsydz, bought externally.
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  title text not null,
  slug text not null unique,
  description text,
  price numeric(12, 2) not null check (price >= 0),
  currency text not null default 'DZD',
  image_url text,
  external_checkout_url text,
  product_format text,
  file_size text,
  tags text[] not null default '{}',
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'published', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.5 product_views: analytics, anonymous views allowed (user_id nullable).
create table if not exists public.product_views (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- 1.6 buy_clicks: outbound clicks to the seller's external checkout.
create table if not exists public.buy_clicks (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  seller_id uuid not null references public.sellers (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- 1.7 favorites: one favorite per (user, product).
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);

-- 1.8 follows: one follow per (user, seller).
create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (seller_id, user_id)
);

-- 1.9 reviews: one review per (user, product), published after moderation.
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);

-- 1.10 reports: moderation reports, target product and/or seller.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products (id) on delete cascade,
  seller_id uuid references public.sellers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null,
  description text,
  status text not null default 'open'
    check (status in ('open', 'in_review', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (product_id is not null or seller_id is not null)
);

-- 2. updated_at auto-touch ------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_sellers_updated_at on public.sellers;
create trigger trg_sellers_updated_at
  before update on public.sellers
  for each row execute function public.set_updated_at();

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_reviews_updated_at on public.reviews;
create trigger trg_reviews_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

drop trigger if exists trg_reports_updated_at on public.reports;
create trigger trg_reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

-- 3. Helper functions for RLS ---------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_seller_owner(p_seller_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.sellers
    where id = p_seller_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_product_owner(p_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.products p
    join public.sellers s on s.id = p.seller_id
    where p.id = p_product_id and s.user_id = auth.uid()
  );
$$;

-- 3.1 Anti-escalation trigger: users cannot grant themselves admin role,
-- and sellers cannot approve their own store. SQL Editor / service_role
-- (auth.uid() is null) always bypasses it, so bootstrap the first admin with:
--   update public.profiles set role = 'admin' where id = '<auth-user-id>';
create or replace function public.prevent_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_table_name = 'profiles'
    and new.role is distinct from old.role
    and not public.is_admin() then
    raise exception 'Only admins can change user roles';
  end if;
  if tg_table_name = 'sellers'
    and new.status is distinct from old.status
    and not public.is_admin() then
    raise exception 'Only admins can change seller status';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_no_escalation on public.profiles;
create trigger trg_profiles_no_escalation
  before update on public.profiles
  for each row execute function public.prevent_privilege_escalation();

drop trigger if exists trg_sellers_no_escalation on public.sellers;
create trigger trg_sellers_no_escalation
  before update on public.sellers
  for each row execute function public.prevent_privilege_escalation();

-- 4. Row Level Security -----------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.sellers enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_views enable row level security;
alter table public.buy_clicks enable row level security;
alter table public.favorites enable row level security;
alter table public.follows enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;

-- 4.1 profiles ----------------------------------------------------------------------
drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all"
  on public.profiles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4.2 sellers -------------------------------------------------------------------------
drop policy if exists "sellers_select_public" on public.sellers;
create policy "sellers_select_public"
  on public.sellers for select
  to anon, authenticated
  using (true);

drop policy if exists "sellers_insert_own" on public.sellers;
create policy "sellers_insert_own"
  on public.sellers for insert
  to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "sellers_update_own" on public.sellers;
create policy "sellers_update_own"
  on public.sellers for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "sellers_admin_all" on public.sellers;
create policy "sellers_admin_all"
  on public.sellers for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4.3 categories (admin-managed, public read) -------------------------------------------
drop policy if exists "categories_select_public" on public.categories;
create policy "categories_select_public"
  on public.categories for select
  to anon, authenticated
  using (true);

drop policy if exists "categories_admin_all" on public.categories;
create policy "categories_admin_all"
  on public.categories for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4.4 products --------------------------------------------------------------------------
-- Public sees published products; sellers see their own; admins see all.
drop policy if exists "products_select_public" on public.products;
create policy "products_select_public"
  on public.products for select
  to anon, authenticated
  using (
    status = 'published'
    or public.is_admin()
    or public.is_seller_owner(seller_id)
  );

-- Sellers create drafts (or submit directly as pending). Publishing is admin-only.
drop policy if exists "products_insert_own" on public.products;
create policy "products_insert_own"
  on public.products for insert
  to authenticated
  with check (
    public.is_seller_owner(seller_id)
    and status in ('draft', 'pending')
  );

drop policy if exists "products_update_own" on public.products;
create policy "products_update_own"
  on public.products for update
  to authenticated
  using (public.is_seller_owner(seller_id))
  with check (
    public.is_seller_owner(seller_id)
    and status in ('draft', 'pending')
  );

drop policy if exists "products_delete_own" on public.products;
create policy "products_delete_own"
  on public.products for delete
  to authenticated
  using (public.is_seller_owner(seller_id));

drop policy if exists "products_admin_all" on public.products;
create policy "products_admin_all"
  on public.products for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4.5 product_views (analytics: seller + admin read, open insert incl. anonymous) ---------
drop policy if exists "product_views_select_owner" on public.product_views;
create policy "product_views_select_owner"
  on public.product_views for select
  to authenticated
  using (public.is_admin() or public.is_product_owner(product_id));

drop policy if exists "product_views_insert_any" on public.product_views;
create policy "product_views_insert_any"
  on public.product_views for insert
  to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists "product_views_admin_all" on public.product_views;
create policy "product_views_admin_all"
  on public.product_views for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4.6 buy_clicks (same pattern as product_views) -------------------------------------------
drop policy if exists "buy_clicks_select_owner" on public.buy_clicks;
create policy "buy_clicks_select_owner"
  on public.buy_clicks for select
  to authenticated
  using (public.is_admin() or public.is_product_owner(product_id));

drop policy if exists "buy_clicks_insert_any" on public.buy_clicks;
create policy "buy_clicks_insert_any"
  on public.buy_clicks for insert
  to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists "buy_clicks_admin_all" on public.buy_clicks;
create policy "buy_clicks_admin_all"
  on public.buy_clicks for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4.7 favorites (users manage only their own) ----------------------------------------------
drop policy if exists "favorites_select_own" on public.favorites;
create policy "favorites_select_own"
  on public.favorites for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "favorites_insert_own" on public.favorites;
create policy "favorites_insert_own"
  on public.favorites for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "favorites_delete_own" on public.favorites;
create policy "favorites_delete_own"
  on public.favorites for delete
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- 4.8 follows (users manage only their own) ------------------------------------------------
drop policy if exists "follows_select_own" on public.follows;
create policy "follows_select_own"
  on public.follows for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "follows_insert_own" on public.follows;
create policy "follows_insert_own"
  on public.follows for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "follows_delete_own" on public.follows;
create policy "follows_delete_own"
  on public.follows for delete
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- 4.9 reviews (public reads approved; authors create/edit own as pending) -------------------
drop policy if exists "reviews_select_public" on public.reviews;
create policy "reviews_select_public"
  on public.reviews for select
  to anon, authenticated
  using (
    status = 'approved'
    or user_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "reviews_insert_own" on public.reviews;
create policy "reviews_insert_own"
  on public.reviews for insert
  to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "reviews_update_own" on public.reviews;
create policy "reviews_update_own"
  on public.reviews for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "reviews_delete_own" on public.reviews;
create policy "reviews_delete_own"
  on public.reviews for delete
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "reviews_admin_all" on public.reviews;
create policy "reviews_admin_all"
  on public.reviews for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4.10 reports (authors file; admins manage) --------------------------------------------------
drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own"
  on public.reports for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own"
  on public.reports for insert
  to authenticated
  with check (user_id = auth.uid() and status = 'open');

drop policy if exists "reports_admin_all" on public.reports;
create policy "reports_admin_all"
  on public.reports for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Indexes ------------------------------------------------------------------------------
-- Note: unique constraints on products.slug, sellers.slug already create indexes.
create index if not exists idx_products_seller on public.products (seller_id);
create index if not exists idx_products_category on public.products (category_id);
create index if not exists idx_products_status on public.products (status);
create index if not exists idx_products_status_created on public.products (status, created_at desc);
create index if not exists idx_products_category_status on public.products (category_id, status);
create index if not exists idx_products_seller_status on public.products (seller_id, status);
create index if not exists idx_sellers_user on public.sellers (user_id);
create index if not exists idx_sellers_status on public.sellers (status);
create index if not exists idx_product_views_product on public.product_views (product_id);
create index if not exists idx_product_views_created on public.product_views (product_id, created_at desc);
create index if not exists idx_buy_clicks_product on public.buy_clicks (product_id);
create index if not exists idx_buy_clicks_seller on public.buy_clicks (seller_id);
create index if not exists idx_favorites_user on public.favorites (user_id);
create index if not exists idx_favorites_product on public.favorites (product_id);
create index if not exists idx_follows_user on public.follows (user_id);
create index if not exists idx_follows_seller on public.follows (seller_id);
create index if not exists idx_reviews_product on public.reviews (product_id);
create index if not exists idx_reviews_product_status on public.reviews (product_id, status);
create index if not exists idx_reports_status on public.reports (status);
create index if not exists idx_reports_product on public.reports (product_id);
create index if not exists idx_reports_seller on public.reports (seller_id);
create index if not exists idx_profiles_role on public.profiles (role);

-- 6. Safe demo categories (no users, no passwords) -------------------------------------------
insert into public.categories (name_ar, name_fr, name_en, slug)
values
  ('مخططات رقمية', 'Planners numériques', 'Digital planners', 'digital-planners'),
  ('قوالب السيرة الذاتية', 'Modèles de CV', 'Resume templates', 'resume-templates'),
  ('فلاتر وإعدادات الصور', 'Presets photo', 'Photo presets', 'photo-presets'),
  ('كتب إلكترونية', 'Ebooks', 'Ebooks', 'ebooks'),
  ('قوالب نوشن', 'Modèles Notion', 'Notion templates', 'notion-templates'),
  ('حزم سوشيال ميديا', 'Packs réseaux sociaux', 'Social media packs', 'social-media-packs')
on conflict (slug) do nothing;
