-- ============================================================================
-- Etsydz Security Fix L-1: notification column-level write protection.
--
-- Root cause: "notifications_update_own" constrains only WHICH rows a
-- recipient may update, not WHICH columns. A direct PostgREST UPDATE on
-- an own row could rewrite title/message/type/product_id/seller_id/
-- created_at (recipient reassignment was already blocked by the policy
-- WITH CHECK), enabling self-inbox content forgery for phishing lures.
--
-- Fix: a BEFORE UPDATE trigger enforcing that normal recipients may
-- change ONLY is_read. All other columns (id, recipient_user_id, type,
-- title, message, product_id, seller_id, created_at) must remain
-- identical. Service role / SQL Editor (auth.uid() null) and admins
-- (is_admin()) bypass, preserving server-side creation/management and
-- admin workflows. RLS policies are intentionally left unchanged; the
-- application already writes only is_read.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Future-writes-only: existing rows are never scanned or rewritten.
-- ============================================================================

create or replace function public.protect_notification_readonly()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL Editor and admins bypass, exactly like the
  -- existing guards in this schema.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  -- Normal recipients may only flip the read state.
  if new.id is distinct from old.id
    or new.recipient_user_id is distinct from old.recipient_user_id
    or new.type is distinct from old.type
    or new.title is distinct from old.title
    or new.message is distinct from old.message
    or new.product_id is distinct from old.product_id
    or new.seller_id is distinct from old.seller_id
    or new.created_at is distinct from old.created_at then
    raise exception 'Notifications are read-only except is_read';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notifications_readonly on public.notifications;
create trigger trg_notifications_readonly
  before update on public.notifications
  for each row execute function public.protect_notification_readonly();
