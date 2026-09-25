-- ============================================================================
-- Etsydz Security Fix M-2: flash-deal product/seller linkage on UPDATE.
--
-- Root cause: "deals_insert_own" verifies that product_id belongs to
-- seller_id (plus published/active checks), but "deals_update_own"
-- checks only is_seller_owner(seller_id). A seller could therefore
-- UPDATE their own deal and re-point product_id at ANOTHER seller's
-- product while still satisfying the ownership check, displaying a
-- false discount on the victim's product page.
--
-- Fix: a BEFORE INSERT OR UPDATE trigger enforcing the invariant that
-- the deal's product must belong to the deal's seller, for every
-- non-admin caller. RLS keeps enforcing row ownership (a seller can
-- still only touch rows whose seller_id they own); the trigger adds
-- the missing linkage enforcement that RLS WITH CHECK does not cover
-- on UPDATE. The INSERT path gets the same invariant as second-layer
-- defense (the INSERT policy already checks it).
--
-- Preserved behavior:
--   * Legitimate seller flows (create/cancel/edit own deals with their
--     own products in app/seller/deals) satisfy the invariant, so they
--     pass unchanged. No application code changes required.
--   * Service role / SQL Editor (auth.uid() null) and admins
--     (is_admin()) bypass, exactly like the other guards in this
--     schema; no admin deal-management flow is restricted.
--   * The existing snapshot_deal_price trigger is untouched and keeps
--     running (separate trigger, alphabetical/creation order does not
--     matter: either order preserves both invariants).
--   * Existing rows are never scanned or rewritten; the trigger
--     constrains future writes only. No unrelated policy/table touched.
--
-- A SECURITY DEFINER function is used (minimal, same pattern as the
-- existing guards) because the check must call is_admin() and read
-- public.products reliably regardless of the caller's own RLS rights.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

create or replace function public.protect_flash_deal_product_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL Editor and admins bypass, as with the other
  -- guards in this schema.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if not exists (
    select 1 from public.products p
    where p.id = new.product_id
      and p.seller_id = new.seller_id
  ) then
    raise exception 'Flash deal product must belong to the deal seller';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_flash_deals_product_owner on public.flash_deals;
create trigger trg_flash_deals_product_owner
  before insert or update on public.flash_deals
  for each row execute function public.protect_flash_deal_product_owner();
