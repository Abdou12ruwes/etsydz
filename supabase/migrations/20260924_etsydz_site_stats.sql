-- ============================================================================
-- Etsydz public site statistics: first-party anonymous visit analytics.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- New table: site_analytics (one row per tracked event; extensible event
-- types for future product/store/search events). Writes go ONLY through
-- the server API route (service_role): no anon/authenticated INSERT policy
-- exists, so visitors can never write fabricated rows directly. Reads are
-- admin-only; the public gets aggregates via /api/public-stats. No RLS
-- weakened. No fake data.
-- ============================================================================

create table if not exists public.site_analytics (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  session_id text,
  event_type text not null check (event_type in (
    'page_view', 'product_view', 'store_view', 'search',
    'favorite', 'follow', 'contact_seller', 'download', 'checkout_click'
  )),
  page_path text not null check (char_length(page_path) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.site_analytics enable row level security;

-- Admin-only reads. No client insert/update/delete policies on purpose:
-- the server API (service_role) is the sole writer after validation.
drop policy if exists "site_analytics_admin_all" on public.site_analytics;
create policy "site_analytics_admin_all"
  on public.site_analytics for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create index if not exists idx_site_analytics_visitor on public.site_analytics (visitor_id);
create index if not exists idx_site_analytics_event on public.site_analytics (event_type, created_at desc);
create index if not exists idx_site_analytics_page on public.site_analytics (page_path, created_at desc);
create index if not exists idx_site_analytics_created on public.site_analytics (created_at desc);

-- Aggregate-only public stats function. SECURITY DEFINER so anonymous
-- visitors get counts without any raw-row access. Returns aggregates only:
-- no ids, no timestamps, no personal data. Executable by anon + authenticated.
create or replace function public.site_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'visitors', (select count(distinct visitor_id) from public.site_analytics),
    'registeredUsers', (select count(*) from public.profiles),
    'registeredSellers', (select count(*) from public.sellers where status = 'approved' and closed_at is null),
    'stores', (
      select count(*) from public.sellers s
      where s.status = 'approved' and s.closed_at is null
        and exists (
          select 1 from public.products p
          where p.seller_id = s.id
            and p.status = 'published'
            and p.deleted_at is null
            and p.is_archived = false
        )
    ),
    'products', (
      select count(*) from public.products p
      join public.sellers s on s.id = p.seller_id
      where p.status = 'published'
        and p.deleted_at is null
        and p.is_archived = false
        and s.status = 'approved'
        and s.closed_at is null
    )
  );
$$;

grant execute on function public.site_stats() to anon, authenticated;
