-- ============================================================================
-- Etsydz Security Fix L-9: admin moderation audit trail.
--
-- Gap: destructive admin deletes were audited (audit() in the DELETE
-- APIs), but day-to-day moderation left no record: seller approve/
-- reject/suspend + reopen handling, product publish/unpublish/reject,
-- landing unpublish (all direct RLS UPDATEs from the admin UI),
-- complaint moderation and collaboration removal (server APIs).
--
-- Fix, reusing admin_audit_logs (no second system):
--   1. Widen entity_type CHECK with complaint/collaboration/landing.
--      Existing rows ('product','store','account') stay valid.
--   2. AFTER UPDATE triggers on sellers/products/landing_pages that log
--      ONLY genuine admin moderation transitions, because the admin UI
--      writes through RLS directly and would otherwise bypass any
--      application-level audit call. Actor is auth.uid() (never client
--      input); rows are written ONLY when the actor is_admin().
--      Ordinary seller/owner updates and service_role writes create NO
--      rows. No-op UPDATEs (moderated fields unchanged) create NO rows.
--   3. Server-API moderation (complaints PATCH, collab removal) is
--      audited from application code via audit(), not triggers.
--
-- Logged content is identifiers + status transitions only: no buyer
-- PII, message bodies, passwords, tokens, or row snapshots. RLS on
-- admin_audit_logs is untouched (admin SELECT only; no client writes),
-- so normal users can neither forge nor alter audit rows.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Future-writes-only: existing rows never scanned or rewritten.
-- ============================================================================

-- 1. Widen entity_type (preserve existing values + rows). --------------------
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'admin_audit_logs_entity_type_check'
  ) then
    alter table public.admin_audit_logs
      drop constraint admin_audit_logs_entity_type_check;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'admin_audit_logs_entity_type_check'
  ) then
    alter table public.admin_audit_logs
      add constraint admin_audit_logs_entity_type_check check (entity_type in (
        'product', 'store', 'account',
        'complaint', 'collaboration', 'landing'
      ));
  end if;
end
$$;

-- 2a. Seller moderation transitions (status + open/close/reopen fields). ----
create or replace function public.audit_seller_moderation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changes text := '';
begin
  -- Admin actor only: ordinary seller/owner updates and service_role
  -- writes create no audit rows.
  if auth.uid() is null or not public.is_admin() then
    return new;
  end if;
  if new.status is distinct from old.status then
    v_changes := v_changes || 'status ' || coalesce(old.status, '?') || '->' || coalesce(new.status, '?') || '; ';
  end if;
  if new.closed_at is distinct from old.closed_at then
    v_changes := v_changes
      || case when new.closed_at is null then 'reopened; ' else 'closed; ' end;
  end if;
  if new.reopen_requested is distinct from old.reopen_requested then
    v_changes := v_changes || 'reopen_requested ' || coalesce(old.reopen_requested::text, '?') || '->' || coalesce(new.reopen_requested::text, '?') || '; ';
  end if;
  -- No moderated field actually changed: no audit row (avoids duplicates
  -- from touch-only or unrelated-column UPDATEs).
  if v_changes = '' then
    return new;
  end if;
  insert into public.admin_audit_logs (admin_id, entity_type, entity_id, entity_name, reason)
  values (auth.uid(), 'store', new.id, left(new.store_name, 200), left(btrim(v_changes), 500));
  return new;
end;
$$;

drop trigger if exists trg_audit_seller_moderation on public.sellers;
create trigger trg_audit_seller_moderation
  after update on public.sellers
  for each row execute function public.audit_seller_moderation();

-- 2b. Product moderation transitions (status only). ---------------------------
create or replace function public.audit_product_moderation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.admin_audit_logs (admin_id, entity_type, entity_id, entity_name, reason)
    values (
      auth.uid(), 'product', new.id, left(new.title, 200),
      left('status ' || coalesce(old.status, '?') || '->' || coalesce(new.status, '?'), 500)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_audit_product_moderation on public.products;
create trigger trg_audit_product_moderation
  after update on public.products
  for each row execute function public.audit_product_moderation();

-- 2c. Landing publish transitions (published <-> unpublished). ---------------
create or replace function public.audit_landing_moderation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    return new;
  end if;
  if new.is_published is distinct from old.is_published then
    insert into public.admin_audit_logs (admin_id, entity_type, entity_id, entity_name, reason)
    values (
      auth.uid(), 'landing', new.id, left(coalesce(new.title, new.slug, '?'), 200),
      case when new.is_published then 'published' else 'unpublished' end
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_audit_landing_moderation on public.landing_pages;
create trigger trg_audit_landing_moderation
  after update on public.landing_pages
  for each row execute function public.audit_landing_moderation();
