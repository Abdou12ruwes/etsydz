-- ============================================================================
-- Etsydz Security Fix H-2: collaboration authorization & state machine.
--
-- Root causes (all enforced only in application code until now):
--   (a) "collab_apps_insert_own" constrained only applicant_id, so a
--       direct PostgREST INSERT could create an application with
--       status='accepted'/'rejected'/'withdrawn', bypassing the
--       creator-decision flow (the API inserts 'pending' only).
--   (b) Nothing at the database layer stopped a user applying to their
--       OWN post (the API rejects own-post, but direct writes did not).
--   (c) "collab_posts_insert_own" constrained only creator_id, so a
--       direct PostgREST INSERT could attach ANY seller_id (another
--       user's store) to the attacker's post (the API verifies
--       seller ownership server-side, but direct writes did not).
--
-- Fix (defense in depth; each invariant held by BOTH policy and trigger):
--   1. Application INSERT policy requires applicant_id = auth.uid()
--      AND status = 'pending'. The initial state can never be chosen.
--   2. BEFORE INSERT trigger on applications rejects non-pending status,
--      applicant/uid mismatch, and self-application (applicant = post
--      creator), for any non-admin caller.
--   3. Post INSERT policy requires creator_id = auth.uid() AND
--      (seller_id IS NULL OR the seller belongs to auth.uid()).
--      Nullable seller_id behavior is preserved.
--   4. BEFORE INSERT OR UPDATE trigger on posts rejects a non-null
--      seller_id the caller does not own (covers post-hoc reassignment
--      via direct UPDATE too), for any non-admin caller.
--
-- Preserved behavior:
--   * All application writes (apply/decide/withdraw) and post writes
--     (create/edit/moderate) go through service_role API routes, where
--     auth.uid() IS NULL, so the triggers bypass exactly like every
--     existing guard in this schema. Admins (is_admin()) also bypass.
--   * No UPDATE/DELETE policies changed: applicants still have NO client
--     update path, so pending->accepted by an applicant stays impossible.
--   * Table/column names, statuses, routes, UX untouched. No other
--     table modified.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

-- 1. Applications: INSERT must be pending + own. -----------------------------
drop policy if exists "collab_apps_insert_own" on public.collaboration_applications;
create policy "collab_apps_insert_own"
  on public.collaboration_applications for insert
  to authenticated
  with check (
    applicant_id = auth.uid()
    and status = 'pending'
  );

-- 2. Application INSERT trigger: state + self-apply invariants. -------------
create or replace function public.protect_collab_application_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creator uuid;
begin
  -- Service role / SQL Editor (auth.uid() null) and admins bypass,
  -- exactly like the existing guards in this schema.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.applicant_id is distinct from auth.uid() then
    raise exception 'Applications may only be created for your own user';
  end if;
  if new.status is distinct from 'pending' then
    raise exception 'New applications must be pending';
  end if;
  select creator_id into v_creator
  from public.collaboration_posts
  where id = new.collaboration_id;
  if v_creator is null then
    raise exception 'Collaboration post not found';
  end if;
  if v_creator = auth.uid() then
    raise exception 'Cannot apply to your own collaboration post';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_collab_apps_no_bypass on public.collaboration_applications;
create trigger trg_collab_apps_no_bypass
  before insert on public.collaboration_applications
  for each row execute function public.protect_collab_application_insert();

-- 3. Posts: INSERT must be own + own-or-null seller. --------------------------
drop policy if exists "collab_posts_insert_own" on public.collaboration_posts;
create policy "collab_posts_insert_own"
  on public.collaboration_posts for insert
  to authenticated
  with check (
    creator_id = auth.uid()
    and (
      seller_id is null
      or public.is_seller_owner(seller_id)
    )
  );

-- 4. Post seller trigger: ownership on INSERT and UPDATE. ---------------------
create or replace function public.protect_collab_post_seller()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL Editor and admins bypass, as above.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.creator_id is distinct from auth.uid() then
    raise exception 'Posts may only be created for your own user';
  end if;
  if new.seller_id is not null and not public.is_seller_owner(new.seller_id) then
    raise exception 'Seller link must belong to your own store';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_collab_posts_seller_guard on public.collaboration_posts;
create trigger trg_collab_posts_seller_guard
  before insert or update on public.collaboration_posts
  for each row execute function public.protect_collab_post_seller();
