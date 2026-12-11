-- ============================================================================
-- Etsydz Security Fix F-3: landing-page product/seller linkage.
--
-- Root cause: "landing_insert_own" / "landing_update_own" (step9 §10.4)
-- verify only is_seller_owner(seller_id) — never that product_id belongs
-- to that same store. Any authenticated seller could therefore point their
-- own landing page at ANOTHER seller's product and publish it. The public
-- /l/{slug} view (components/LandingView.jsx) loads the product by
-- lp.product_id alone, so the page displayed the victim's title/price/
-- image under the attacker's landing with an attacker-controlled outbound
-- link (cta_destination) — identity impersonation / phishing. Order
-- creation was never defrauded (api/orders/create re-checks the linkage),
-- but the displayed page lied.
--
-- Fix: a BEFORE INSERT OR UPDATE trigger enforcing that the landing's
-- product belongs to the landing's seller, for every non-admin caller —
-- the same pattern as M-2 (flash deals) and H-2 (collaboration posts).
-- RLS keeps enforcing row ownership; the trigger adds the linkage check
-- that RLS WITH CHECK does not cover on UPDATE.
--
-- Preserved behavior:
--   * Legitimate seller flows (create/edit own landing pages with their
--     own products in app/seller/landing) satisfy the invariant and pass
--     unchanged. The editor's product dropdown only ever lists the
--     seller's own products; this guard makes that server-enforced.
--   * Service role / SQL Editor (auth.uid() null) and admins
--     (is_admin()) bypass, exactly like the other guards in this schema:
--     the admin unpublish flow (app/admin/page.js) is unaffected.
--   * On UPDATE the check runs ONLY when product_id/seller_id actually
--     change, so legacy rows written before this guard can still be
--     edited (title, publish toggle, sections, ...) — only re-pointing
--     their product linkage is rejected. Existing rows are never
--     rewritten or deleted.
--
-- A SECURITY DEFINER function is used (minimal, same pattern as the
-- existing guards) because the check must call is_admin() and read
-- public.products reliably regardless of the caller's own RLS rights.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

create or replace function public.protect_landing_product_owner()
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
  -- Only enforce when the linkage itself is being (re)written: ordinary
  -- edits of a pre-existing row must keep working.
  if tg_op = 'UPDATE'
     and new.product_id is not distinct from old.product_id
     and new.seller_id is not distinct from old.seller_id then
    return new;
  end if;
  if not exists (
    select 1 from public.products p
    where p.id = new.product_id
      and p.seller_id = new.seller_id
  ) then
    raise exception 'Landing page product must belong to the landing seller';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_landing_pages_product_owner on public.landing_pages;
create trigger trg_landing_pages_product_owner
  before insert or update on public.landing_pages
  for each row execute function public.protect_landing_product_owner();
