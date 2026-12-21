-- ============================================================================
-- Etsydz creator approval workflow: a new creator account is a REQUEST that
-- stays invisible until an admin publishes it. Run in Supabase Dashboard >
-- SQL Editor (as postgres). Idempotent; existing rows are untouched.
-- Model: applicants insert with status 'pending' (enforced by trigger, not
-- just by convention); only an admin may move a row to 'active'; rejected
-- applicants can edit and resubmit. No existing tables altered.
-- ============================================================================

-- 1. Status lifecycle: pending (new default) | active | hidden | rejected.
alter table public.creators drop constraint if exists creators_status_check;
alter table public.creators add constraint creators_status_check
  check (status in ('pending', 'active', 'hidden', 'rejected'));
alter table public.creators alter column status set default 'pending';

-- 2. The old WITH CHECK only allowed the owner's own row, which would have
--    blocked admin approval of someone else's profile.
drop policy if exists "creators update own" on public.creators;
create policy "creators update own" on public.creators
  for update using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- 3. Guard: non-admins can never self-publish. New rows are forced to
--    'pending', and only an admin may transition a row TO 'active'.
--    (Owners may still edit their row, hide it, or resubmit a rejection.)
create or replace function public.guard_creator_status() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending';
    elsif new.status = 'active' and old.status is distinct from 'active' then
      raise exception 'creators_publish_forbidden';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists creators_guard_status on public.creators;
create trigger creators_guard_status before insert or update on public.creators
  for each row execute function public.guard_creator_status();

-- 4. Admin queue lookup: pending requests newest first.
create index if not exists idx_creators_pending
  on public.creators (created_at desc) where status = 'pending';

-- 5. Creator accounts never sell: a creators row in the caller's session
--    blocks any new store or product insert (profile + messages only).
--    Admins are exempt (they moderate stores for others).
create or replace function public.guard_creator_no_selling() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if not public.is_admin()
     and exists (select 1 from public.creators where user_id = auth.uid()) then
    raise exception 'creator_cannot_sell';
  end if;
  return new;
end;
$$;

drop trigger if exists sellers_creator_no_selling on public.sellers;
create trigger sellers_creator_no_selling before insert on public.sellers
  for each row execute function public.guard_creator_no_selling();

drop trigger if exists products_creator_no_selling on public.products;
create trigger products_creator_no_selling before insert on public.products
  for each row execute function public.guard_creator_no_selling();
