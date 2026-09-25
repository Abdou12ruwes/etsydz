-- ============================================================================
-- Etsydz Security Fix M-4: analytics event abuse (gaming MI metrics).
--
-- Root cause: product_views, buy_clicks and landing_page_events accepted
-- direct anonymous INSERTs from the browser (RLS insert_any policies),
-- with only client-side guards. Scripted traffic could inflate views,
-- clicks and landing events without limit, directly gaming the
-- market_intelligence() aggregates, trending scores and seller stats.
--
-- Fix (server-side ingestion, Option A):
--   1. New API route /api/events/record (service_role) is the sole
--      writer: it validates the target exists and is publicly eligible,
--      derives seller_id/user_id server-side (never from the body),
--      dedupes per httpOnly visitor cookie (60s), caps per-source
--      attempts (60/min, memory-only) and per-target hourly volume.
--   2. visitor_id columns below support that per-visitor dedupe (random
--      UUIDs, same privacy pattern as site_analytics.visitor_id; no
--      PII, nullable, no backfill of legacy rows).
--   3. The three anonymous INSERT policies are dropped, so direct
--      PostgREST event injection is denied for everyone (service_role
--      API writes bypass RLS as before). Owner/admin SELECT policies,
--      MI RPCs and all aggregations are untouched.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

-- 1. Visitor columns for per-visitor dedupe (nullable, no backfill). --------
alter table public.product_views
  add column if not exists visitor_id uuid;
alter table public.buy_clicks
  add column if not exists visitor_id uuid;
alter table public.landing_page_events
  add column if not exists visitor_id uuid;

create index if not exists idx_product_views_visitor_dedupe
  on public.product_views (product_id, visitor_id, created_at desc);
create index if not exists idx_buy_clicks_visitor_dedupe
  on public.buy_clicks (product_id, visitor_id, created_at desc);
create index if not exists idx_lp_events_visitor_dedupe
  on public.landing_page_events (landing_page_id, visitor_id, created_at desc);

-- 2. Remove direct anonymous INSERT: server API is the sole writer. ---------
drop policy if exists "product_views_insert_any" on public.product_views;
drop policy if exists "buy_clicks_insert_any" on public.buy_clicks;
drop policy if exists "lp_events_insert_any" on public.landing_page_events;
