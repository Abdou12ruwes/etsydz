-- ============================================================================
-- Etsydz Flash Deals: limited-time promotional prices on existing products.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Model: one active deal per product (partial unique index). A deal is
-- live only while status='active' AND now in [starts_at, ends_at) AND
-- (max_quantity null OR sold_quantity < max_quantity) — enforced in app
-- queries AND RLS, never by cron alone. original_price is snapshotted
-- from products.price by trigger (never trusted from the client).
-- sold_quantity increments when the future order system connects; the
-- CHECK already guards the limit. No fake data.
-- ============================================================================

create table if not exists public.flash_deals (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  seller_id uuid not null references public.sellers (id) on delete cascade,
  deal_price numeric(12, 2) not null check (deal_price > 0),
  original_price numeric(12, 2) not null check (original_price > 0),
  max_quantity integer check (max_quantity is null or max_quantity > 0),
  sold_quantity integer not null default 0 check (sold_quantity >= 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (deal_price < original_price),
  check (max_quantity is null or sold_quantity <= max_quantity)
);

-- One active deal per product: prevents conflicting simultaneous deals.
create unique index if not exists idx_flash_deals_one_active
  on public.flash_deals (product_id)
  where status = 'active';

-- Snapshot original_price from the product; sellers cannot set or change it.
create or replace function public.snapshot_deal_price()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p_price numeric(12, 2);
begin
  if tg_op = 'INSERT' then
    select price into p_price from public.products where id = new.product_id;
    if p_price is null then
      raise exception 'Flash deals require an existing product';
    end if;
    new.original_price := p_price;
    new.sold_quantity := 0;
    return new;
  end if;
  new.original_price := old.original_price;
  return new;
end;
$$;

drop trigger if exists trg_flash_deals_snapshot on public.flash_deals;
create trigger trg_flash_deals_snapshot
  before insert or update on public.flash_deals
  for each row execute function public.snapshot_deal_price();

drop trigger if exists trg_flash_deals_updated_at on public.flash_deals;
create trigger trg_flash_deals_updated_at
  before update on public.flash_deals
  for each row execute function public.set_updated_at();

alter table public.flash_deals enable row level security;

-- Public: currently-live deals only. Windows enforced in RLS itself.
drop policy if exists "deals_select_public" on public.flash_deals;
create policy "deals_select_public"
  on public.flash_deals for select
  to anon, authenticated
  using (
    status = 'active'
    and starts_at <= now()
    and ends_at > now()
    and (max_quantity is null or sold_quantity < max_quantity)
  );

-- Owners: full access to their own rows, but only on published, active,
-- non-trashed products they own.
drop policy if exists "deals_insert_own" on public.flash_deals;
create policy "deals_insert_own"
  on public.flash_deals for insert
  to authenticated
  with check (
    public.is_seller_owner(seller_id)
    and exists (
      select 1 from public.products p
      where p.id = product_id
        and p.seller_id = seller_id
        and p.status = 'published'
        and p.deleted_at is null
        and p.is_archived = false
    )
  );

drop policy if exists "deals_update_own" on public.flash_deals;
create policy "deals_update_own"
  on public.flash_deals for update
  to authenticated
  using (public.is_seller_owner(seller_id))
  with check (public.is_seller_owner(seller_id));

drop policy if exists "deals_delete_own" on public.flash_deals;
create policy "deals_delete_own"
  on public.flash_deals for delete
  to authenticated
  using (public.is_seller_owner(seller_id));

drop policy if exists "deals_admin_all" on public.flash_deals;
create policy "deals_admin_all"
  on public.flash_deals for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create index if not exists idx_flash_deals_product on public.flash_deals (product_id);
create index if not exists idx_flash_deals_seller on public.flash_deals (seller_id);
create index if not exists idx_flash_deals_window on public.flash_deals (status, starts_at, ends_at);
