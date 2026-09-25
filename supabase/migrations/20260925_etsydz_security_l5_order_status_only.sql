-- ============================================================================
-- Etsydz Security Fix L-5: seller order updates limited to status.
--
-- Root cause: "orders_update_seller" constrains only WHICH rows a seller
-- may update, and protect_order_ownership() pinned only buyer_id,
-- seller_id, product_id, unit_price and total_amount. A direct PostgREST
-- UPDATE on an own order could therefore rewrite quantity, currency,
-- amount (legacy financial column), buyer PII (name/phone/email/address/
-- city/note), landing_page_id, payment_reference and the created/
-- completed/cancelled timestamps. The application itself writes only
-- {status} (app/seller/orders/page.js).
--
-- Fix: replace protect_order_ownership() so non-admin callers may change
-- ONLY status. updated_at is pinned as well: the existing
-- trg_orders_updated_at fires AFTER this guard (alphabetical trigger
-- order: trg_orders_immutable < trg_orders_updated_at) and sets
-- updated_at = now() itself, so a legitimate {status} update passes this
-- guard with updated_at untouched and still gets its automatic touch,
-- while a client-supplied updated_at is rejected instead of becoming a
-- bypass. Service role / SQL Editor (auth.uid() null) and admins
-- (is_admin()) bypass, preserving order creation, admin management and
-- all server-side flows. RLS, status values, transitions, UI and payment
-- logic untouched. Future-writes-only: existing rows never rewritten.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

create or replace function public.protect_order_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL Editor and admins bypass, exactly as before.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  -- Normal sellers may change ONLY the order status. Every other column
  -- (ownership, financials, buyer PII, landing link, payment reference
  -- and all timestamps, including updated_at which the dedicated
  -- trg_orders_updated_at trigger maintains automatically) must stay
  -- identical, otherwise the update is rejected.
  if new.id is distinct from old.id
    or new.buyer_id is distinct from old.buyer_id
    or new.seller_id is distinct from old.seller_id
    or new.product_id is distinct from old.product_id
    or new.amount is distinct from old.amount
    or new.currency is distinct from old.currency
    or new.payment_reference is distinct from old.payment_reference
    or new.created_at is distinct from old.created_at
    or new.completed_at is distinct from old.completed_at
    or new.cancelled_at is distinct from old.cancelled_at
    or new.landing_page_id is distinct from old.landing_page_id
    or new.buyer_name is distinct from old.buyer_name
    or new.buyer_phone is distinct from old.buyer_phone
    or new.buyer_email is distinct from old.buyer_email
    or new.buyer_address is distinct from old.buyer_address
    or new.buyer_city is distinct from old.buyer_city
    or new.buyer_note is distinct from old.buyer_note
    or new.quantity is distinct from old.quantity
    or new.unit_price is distinct from old.unit_price
    or new.total_amount is distinct from old.total_amount
    or new.updated_at is distinct from old.updated_at then
    raise exception 'Sellers may only update order status';
  end if;
  return new;
end;
$$;

-- The existing trg_orders_immutable trigger is intentionally left
-- untouched: it now executes the replaced function above. Trigger firing
-- order is unchanged (trg_orders_immutable runs before
-- trg_orders_updated_at alphabetically), so the automatic updated_at
-- touch still applies after this guard passes a legitimate update.
