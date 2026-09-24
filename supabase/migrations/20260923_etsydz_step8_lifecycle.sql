-- ============================================================================
-- Etsydz Step 8: store/product lifecycle, files, downloads, notifications
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Changes vs initial schema:
--   * products: file columns, trash columns, archive flag
--   * sellers: close/reopen lifecycle columns (no new status values)
--   * new tables: product_downloads, notifications
--   * RLS: seller product policies now allow 'published' (direct publishing
--     with UI validation); public product reads exclude trash/archived.
--     Nothing else is weakened. No service_role in client code paths.
--   * Storage buckets: product-images (public), product-files (private)
-- ============================================================================

-- 1. Product file + trash/archive columns ---------------------------------------
alter table public.products
  add column if not exists file_path text,
  add column if not exists file_name text,
  add column if not exists file_size_bytes bigint
    check (file_size_bytes is null or file_size_bytes >= 0),
  add column if not exists deleted_at timestamptz,
  add column if not exists previous_status text,
  add column if not exists is_archived boolean not null default false;

-- 2. Store open/close lifecycle columns (status values unchanged) ------------------
alter table public.sellers
  add column if not exists closed_at timestamptz,
  add column if not exists close_reason text,
  add column if not exists reopen_requested boolean not null default false,
  add column if not exists reopen_reason text;

-- 3. Free-product download records (max 3 per user enforced in API) ------------------
create table if not exists public.product_downloads (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 4. Seller notifications (created server-side only) ------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in (
    'follow', 'review', 'buy_click',
    'product_published', 'product_unpublished', 'product_status',
    'store_approved', 'store_rejected', 'store_suspended', 'store_reopened'
  )),
  title text not null,
  message text,
  product_id uuid references public.products (id) on delete cascade,
  seller_id uuid references public.sellers (id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. RLS for new tables --------------------------------------------------------------------
alter table public.product_downloads enable row level security;
alter table public.notifications enable row level security;

-- 5.1 product_downloads: buyers insert own rows; owners/admins read.
drop policy if exists "downloads_insert_own" on public.product_downloads;
create policy "downloads_insert_own"
  on public.product_downloads for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "downloads_select_own" on public.product_downloads;
create policy "downloads_select_own"
  on public.product_downloads for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.is_product_owner(product_id)
  );

-- 5.2 notifications: NO direct client insert (server API + service_role only).
-- Recipients read/update/delete their own; admins manage all.
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (recipient_user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using (recipient_user_id = auth.uid() or public.is_admin())
  with check (recipient_user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own"
  on public.notifications for delete
  to authenticated
  using (recipient_user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_admin_all" on public.notifications;
create policy "notifications_admin_all"
  on public.notifications for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Direct seller publishing (Step 8 Part 3/6).
-- Sellers may now save draft/pending/published on OWN products only.
-- 'rejected' remains admin-only via products_admin_all. UI validates
-- completeness before offering publish; RLS keeps ownership enforcement.
drop policy if exists "products_insert_own" on public.products;
create policy "products_insert_own"
  on public.products for insert
  to authenticated
  with check (
    public.is_seller_owner(seller_id)
    and status in ('draft', 'pending', 'published')
  );

drop policy if exists "products_update_own" on public.products;
create policy "products_update_own"
  on public.products for update
  to authenticated
  using (public.is_seller_owner(seller_id))
  with check (
    public.is_seller_owner(seller_id)
    and status in ('draft', 'pending', 'published')
  );

-- 7. Public product reads exclude trash and archived (strengthening only).
drop policy if exists "products_select_public" on public.products;
create policy "products_select_public"
  on public.products for select
  to anon, authenticated
  using (
    deleted_at is null
    and is_archived = false
    and (
      status = 'published'
      or public.is_admin()
      or public.is_seller_owner(seller_id)
    )
  );

-- 8. Storage buckets ------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('product-files', 'product-files', false)
on conflict (id) do nothing;

-- 8.1 product-images: public read; owners write under sellers/{sellerId}/...
drop policy if exists "images_public_read" on storage.objects;
create policy "images_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "images_owner_insert" on storage.objects;
create policy "images_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.sellers
      where user_id = auth.uid()
        and id::text = (storage.foldername(name))[2]
    )
  );

drop policy if exists "images_owner_update" on storage.objects;
create policy "images_owner_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.sellers
      where user_id = auth.uid()
        and id::text = (storage.foldername(name))[2]
    )
  )
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.sellers
      where user_id = auth.uid()
        and id::text = (storage.foldername(name))[2]
    )
  );

drop policy if exists "images_owner_delete" on storage.objects;
create policy "images_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.sellers
      where user_id = auth.uid()
        and id::text = (storage.foldername(name))[2]
    )
  );

-- 8.2 product-files: PRIVATE. No anonymous access at all. Owners manage
-- their own seller folder; buyers download only via signed URLs minted
-- server-side after eligibility checks.
drop policy if exists "files_owner_read" on storage.objects;
create policy "files_owner_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'product-files'
    and exists (
      select 1 from public.sellers
      where user_id = auth.uid()
        and id::text = (storage.foldername(name))[2]
    )
  );

drop policy if exists "files_owner_insert" on storage.objects;
create policy "files_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'product-files'
    and exists (
      select 1 from public.sellers
      where user_id = auth.uid()
        and id::text = (storage.foldername(name))[2]
    )
  );

drop policy if exists "files_owner_delete" on storage.objects;
create policy "files_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'product-files'
    and exists (
      select 1 from public.sellers
      where user_id = auth.uid()
        and id::text = (storage.foldername(name))[2]
    )
  );

-- 9. Indexes -------------------------------------------------------------------------------
create index if not exists idx_products_deleted on public.products (deleted_at);
create index if not exists idx_products_archived on public.products (is_archived);
create index if not exists idx_products_seller_deleted on public.products (seller_id, deleted_at);
create index if not exists idx_sellers_closed on public.sellers (closed_at);
create index if not exists idx_sellers_reopen on public.sellers (reopen_requested);
create index if not exists idx_downloads_product_user on public.product_downloads (product_id, user_id);
create index if not exists idx_downloads_created on public.product_downloads (created_at desc);
create index if not exists idx_notifications_recipient on public.notifications (recipient_user_id, is_read, created_at desc);
create index if not exists idx_notifications_created on public.notifications (created_at desc);
