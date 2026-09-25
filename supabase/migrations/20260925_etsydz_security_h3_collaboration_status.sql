-- ============================================================================
-- Etsydz Security Fix H-3: collaboration post status authorization.
--
-- Root cause: "collab_posts_update_own" allows the creator to UPDATE any
-- column of their own post with no status restriction. The application
-- API (app/api/collaborations/[id]/route.js) is stricter: a non-admin
-- owner may set status only within {open, paused, closed, expired},
-- while 'removed' is admin-only (moderation). A direct PostgREST UPDATE
-- of {status:'removed'} by the owner bypassed that rule entirely.
-- Non-owners/applicants were already blocked by RLS (creator-only
-- update policy), so the gap is exactly: owner -> 'removed'.
--
-- Fix: a narrowly scoped BEFORE UPDATE trigger that mirrors the API:
--   * status unchanged  -> no extra enforcement (content edits, H-2
--     seller checks, updated_at flow all preserved exactly as today).
--   * status changed    -> service_role / SQL Editor (auth.uid() null)
--     and admins (is_admin()) bypass, as with every existing guard;
--     any other caller targeting 'removed' is rejected. All other
--     owner transitions ({open,paused,closed,expired} in any direction,
--     including un-remove) are allowed, matching the API which validates
--     only the target value, never the from-state.
--
-- Preserved (NOT touched): H-2 policies, triggers and functions
-- (protect_collab_application_insert, trg_collab_apps_no_bypass,
-- protect_collab_post_seller, trg_collab_posts_seller_guard,
-- collab_apps_insert_own, collab_posts_insert_own), all other RLS,
-- all other tables, statuses, routes and UX.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

create or replace function public.protect_collab_post_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Ordinary content edits (no status change) keep existing behavior.
  if new.status is not distinct from old.status then
    return new;
  end if;
  -- Service role / SQL Editor and admins bypass, exactly like the
  -- existing guards in this schema. The API routes (service_role)
  -- perform their own owner/admin authorization in application code.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  -- Mirror the API rule: 'removed' is admin-only moderation state.
  if new.status = 'removed' then
    raise exception 'Only admins can remove collaboration posts';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_collab_posts_status_guard on public.collaboration_posts;
create trigger trg_collab_posts_status_guard
  before update on public.collaboration_posts
  for each row execute function public.protect_collab_post_status();
