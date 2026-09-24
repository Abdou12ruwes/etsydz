-- ============================================================================
-- Etsydz complaints & support system.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- New table: complaints (guests allowed -> user_id nullable; server API
-- is the only writer for guests). No existing tables altered except the
-- notifications type list (extended, never narrowed). No RLS weakened.
-- ============================================================================

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_number text not null unique,
  user_id uuid references public.profiles (id) on delete set null,
  user_role text check (user_role is null or user_role in ('guest', 'buyer', 'seller')),
  name text,
  email text,
  phone text,
  category text not null check (category in (
    'general', 'product', 'seller', 'order',
    'payment', 'technical', 'fraud', 'copyright', 'other'
  )),
  subject text not null check (char_length(subject) between 1 and 160),
  message text not null check (char_length(message) between 1 and 5000),
  product_id uuid references public.products (id) on delete set null,
  seller_id uuid references public.sellers (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  status text not null default 'OPEN' check (status in (
    'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED'
  )),
  priority text not null default 'NORMAL' check (priority in (
    'LOW', 'NORMAL', 'HIGH', 'URGENT'
  )),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

drop trigger if exists trg_complaints_updated_at on public.complaints;
create trigger trg_complaints_updated_at
  before update on public.complaints
  for each row execute function public.set_updated_at();

alter table public.complaints enable row level security;

-- Authenticated users read only their own rows. No public read.
-- Sellers/admin reads go through ownership-checked server APIs.
drop policy if exists "complaints_select_own" on public.complaints;
create policy "complaints_select_own"
  on public.complaints for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "complaints_admin_all" on public.complaints;
create policy "complaints_admin_all"
  on public.complaints for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- NOTE: no client INSERT/UPDATE/DELETE policies on purpose. All writes go
-- through server API routes (service_role) with validation, so guests can
-- file complaints while no browser can write arbitrarily.

-- Notifications: allow complaint event types.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type in (
    'follow', 'review', 'buy_click',
    'product_published', 'product_unpublished', 'product_status',
    'store_approved', 'store_rejected', 'store_suspended', 'store_reopened',
    'message', 'conversation_closed', 'order_update',
    'complaint_new', 'complaint_update'
  ));

create index if not exists idx_complaints_user on public.complaints (user_id);
create index if not exists idx_complaints_seller on public.complaints (seller_id);
create index if not exists idx_complaints_product on public.complaints (product_id);
create index if not exists idx_complaints_order on public.complaints (order_id);
create index if not exists idx_complaints_status on public.complaints (status);
create index if not exists idx_complaints_created on public.complaints (created_at desc);
create index if not exists idx_complaints_number on public.complaints (complaint_number);
create index if not exists idx_complaints_email on public.complaints (email);
