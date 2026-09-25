-- ============================================================================
-- Etsydz physical commerce: store types + physical products + variants.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Strategy: EXTEND existing tables (no duplicates, no data loss).
--   * sellers.store_type: 'digital' (default, keeps existing sellers working)
--     or 'physical'. No "both". Roles (buyer/seller/admin) untouched.
--   * sellers: social/contact columns for physical onboarding.
--     logo_url/banner_url are reused as store image/cover.
--   * products.product_type + physical columns (price stays numeric DZD).
--   * new table product_variants (extensible: sku/price/stock/image).
--   * notifications: + low_stock / out_of_stock types.
-- Existing RLS is type-agnostic (owner-based) and needs NO changes except
-- brand-new variant policies. Approval lifecycle/statuses untouched.
-- ============================================================================

-- 1. Store type + contact/social columns ---------------------------------------------
alter table public.sellers
  add column if not exists store_type text not null default 'digital'
    check (store_type in ('digital', 'physical')),
  add column if not exists facebook_url text,
  add column if not exists tiktok_url text,
  add column if not exists phone text,
  add column if not exists email text;

-- 2. Physical product columns (digital flows ignore them) ----------------------------------
alter table public.products
  add column if not exists product_type text not null default 'digital'
    check (product_type in ('digital', 'physical')),
  add column if not exists discount_price numeric(12, 2)
    check (discount_price is null or (discount_price >= 0)),
  add column if not exists stock_quantity integer
    check (stock_quantity is null or stock_quantity >= 0),
  add column if not exists weight text,
  add column if not exists images text[] not null default '{}',
  add column if not exists shipping_available boolean not null default false,
  add column if not exists shipping_fee numeric(12, 2),
  add column if not exists delivery_regions text[] not null default '{}',
  add column if not exists estimated_delivery_days text,
  add column if not exists pickup_available boolean not null default false;

-- Discount must stay below the base price (when both are set).
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_discount_check'
  ) then
    alter table public.products
      add constraint products_discount_check check (
        discount_price is null or price is null or discount_price < price
      );
  end if;
end
$$;

-- 3. Product variants (extensible per-variant sku/price/stock/image) --------------------------
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  sku text,
  price_override numeric(12, 2) check (price_override is null or price_override >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_url text,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.product_variants enable row level security;

-- Owners manage variants of their own products; public reads variants of
-- publicly visible products; admins manage all.
drop policy if exists "variants_select_public" on public.product_variants;
create policy "variants_select_public"
  on public.product_variants for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.products p
      join public.sellers s on s.id = p.seller_id
      where p.id = product_id
        and p.status = 'published'
        and p.deleted_at is null
        and p.is_archived = false
        and s.status = 'approved'
        and s.closed_at is null
    )
    or public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_id
        and public.is_seller_owner(p.seller_id)
    )
  );

drop policy if exists "variants_owner_all" on public.product_variants;
create policy "variants_owner_all"
  on public.product_variants for all
  to authenticated
  using (
    exists (
      select 1 from public.products p
      where p.id = product_id
        and public.is_seller_owner(p.seller_id)
    )
  )
  with check (
    exists (
      select 1 from public.products p
      where p.id = product_id
        and public.is_seller_owner(p.seller_id)
    )
  );

drop policy if exists "variants_admin_all" on public.product_variants;
create policy "variants_admin_all"
  on public.product_variants for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Notification types for stock alerts ----------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type in (
    'follow', 'review', 'buy_click',
    'product_published', 'product_unpublished', 'product_status',
    'store_approved', 'store_rejected', 'store_suspended', 'store_reopened',
    'message', 'conversation_closed', 'order_update',
    'complaint_new', 'complaint_update',
    'low_stock', 'out_of_stock'
  ));

-- 5. Indexes -------------------------------------------------------------------------------------------
create index if not exists idx_sellers_store_type on public.sellers (store_type);
create index if not exists idx_products_product_type on public.products (product_type);
create index if not exists idx_products_type_status on public.products (product_type, status);
create index if not exists idx_variants_product on public.product_variants (product_id, position);
