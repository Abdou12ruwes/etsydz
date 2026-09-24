-- ============================================================================
-- Etsydz trigger fix: split shared anti-escalation function per table.
-- Root cause: prevent_privilege_escalation() was attached to BOTH profiles
-- and sellers but referenced NEW.role (a profiles-only column), so every
-- UPDATE on sellers died with 42703 "record new has no field role".
-- Fix: two single-table functions, identical security behavior.
-- Safe to re-run. No RLS changes. No new columns.
-- Run in Supabase Dashboard > SQL Editor (as postgres).
-- ============================================================================

create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.role is distinct from old.role
    and not public.is_admin() then
    raise exception 'Only admins can change user roles';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_seller_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.status is distinct from old.status
    and not public.is_admin() then
    raise exception 'Only admins can change seller status';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_no_escalation on public.profiles;
create trigger trg_profiles_no_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_escalation();

drop trigger if exists trg_sellers_no_escalation on public.sellers;
create trigger trg_sellers_no_escalation
  before update on public.sellers
  for each row execute function public.prevent_seller_status_change();

-- Optional cleanup of the old shared function (no longer referenced).
-- Kept commented to avoid dropping anything another object might use.
-- drop function if exists public.prevent_privilege_escalation();
