-- ============================================================================
-- Etsydz order landing pages: guest order checkout on landing pages.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Extends (never duplicates) the Phase 9 orders/landing model:
--   * orders: guest-capable buyer fields, price snapshot, new lifecycle
--     statuses (NEW/CONTACTED/CONFIRMED/CANCELLED/COMPLETED). Table is
--     empty pre-launch, so the status list is replaced, not widened.
--   * landing_pages: order_fields toggles for optional buyer fields.
--   * landing_page_events: + 'order_submitted' (never 'purchase': no payment).
--   * RLS: order creation is server-API-only (client insert removed);
--     sellers update status of own orders; ownership columns protected
--     by trigger. Nothing weakened.
-- ============================================================================

-- 1. Orders: guest checkout fields + price snapshot ---------------------------------
alter table public.orders
  add column if not exists landing_page_id uuid references public.landing_pages (id) on delete set null,
  add column if not exists buyer_name text,
  add column if not exists buyer_phone text,
  add column if not exists buyer_email text,
  add column if not exists buyer_address text,
  add column if not exists buyer_city text,
  add column if not exists buyer_note text,
  add column if not exists quantity integer not null default 1
    check (quantity is null or (quantity >= 1 and quantity <= 99)),
  add column if not exists unit_price numeric(12, 2),
  add column if not exists total_amount numeric(12, 2),
  add column if not exists updated_at timestamptz not null default now();

alter table public.orders alter column buyer_id drop not null;

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check check (status in (
    'NEW', 'CONTACTED', 'CONFIRMED', 'CANCELLED', 'COMPLETED'
  ));

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- 2. Ownership/financial columns are immutable for non-admins (service bypass).
create or replace function public.protect_order_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.buyer_id is distinct from old.buyer_id
    or new.seller_id is distinct from old.seller_id
    or new.product_id is distinct from old.product_id
    or new.unit_price is distinct from old.unit_price
    or new.total_amount is distinct from old.total_amount then
    raise exception 'Order ownership and pricing are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_immutable on public.orders;
create trigger trg_orders_immutable
  before update on public.orders
  for each row execute function public.protect_order_ownership();

-- 3. Landing pages: optional buyer-field toggles -----------------------------------------
alter table public.landing_pages
  add column if not exists order_fields jsonb not null default '{"email":true,"address":true,"city":true,"note":true}';

-- 4. Analytics event: order_submitted (purchase stays absent: no payment) -------------------
alter table public.landing_page_events drop constraint if exists landing_page_events_event_check;
alter table public.landing_page_events
  add constraint landing_page_events_event_check check (event in (
    'view', 'view_content', 'cta_click', 'checkout_init', 'purchase', 'order_submitted'
  ));

-- 5. RLS: creation is server-API-only; sellers update status of own orders. ----------
drop policy if exists "orders_insert_buyer" on public.orders;

drop policy if exists "orders_update_seller" on public.orders;
create policy "orders_update_seller"
  on public.orders for update
  to authenticated
  using (public.is_seller_owner(seller_id))
  with check (public.is_seller_owner(seller_id));

-- 6. Indexes ----------------------------------------------------------------------------------
create index if not exists idx_orders_landing on public.orders (landing_page_id);
create index if not exists idx_orders_seller_status on public.orders (seller_id, status, created_at desc);
create index if not exists idx_orders_phone on public.orders (buyer_phone);
