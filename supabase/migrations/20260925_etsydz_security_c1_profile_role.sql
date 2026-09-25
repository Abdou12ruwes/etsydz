-- ============================================================================
-- Etsydz Security Fix C-1: profile-role privilege escalation on INSERT.
--
-- Root cause: the "profiles_insert_own" RLS policy constrained only
--   WITH CHECK (id = auth.uid())
-- so any authenticated user could insert their OWN profile row with
-- role = 'admin' via a direct PostgREST call, bypassing the
-- application code (which inserts role = 'buyer'). The existing
-- anti-escalation trigger (prevent_role_escalation) fires only on
-- UPDATE, and since is_admin() trusts profiles.role, winning the
-- initial INSERT meant full admin. No BEFORE INSERT protection existed.
--
-- Defense in depth (two independent layers, either one blocks C-1):
--   Layer A (RLS): self-service INSERT now requires role = 'buyer'.
--     Admins keep full insert rights via the untouched
--     "profiles_admin_all" policy; service_role / SQL Editor bootstrap
--     bypasses RLS entirely, so the documented first-admin bootstrap
--     (update profiles set role='admin' ...) keeps working.
--   Layer B (trigger): BEFORE INSERT guard rejects any non-admin,
--     non-service attempt to insert a non-'buyer' role, even if the
--     policy were ever recreated loosely in the future.
--
-- Preserved behavior:
--   * Normal signup (AuthProvider inserts {id, full_name, role:'buyer'})
--     passes both layers unchanged.
--   * UPDATE protection (prevent_role_escalation) untouched.
--   * profiles_admin_all, select/update policies untouched.
--   * No other table, column, role name, URL, or workflow modified.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

-- Layer A: tighten the self-service INSERT policy to buyer-only. --------
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (
    id = auth.uid()
    and role = 'buyer'
  );

-- Layer B: BEFORE INSERT guard as second line of defense. ---------------
create or replace function public.prevent_role_escalation_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL Editor bootstrap (auth.uid() is null) bypasses,
  -- exactly like the existing UPDATE guards.
  if auth.uid() is null then
    return new;
  end if;
  -- Existing admins may still manage roles (no app workflow does this
  -- today, but the capability is preserved for legitimate administration).
  if public.is_admin() then
    return new;
  end if;
  -- Ordinary users may only ever create their own row as buyer.
  -- (The id = auth.uid() part is enforced by the RLS policy above;
  -- the trigger pins the role even if the policy were ever loosened.)
  if new.id is distinct from auth.uid() then
    raise exception 'Profiles may only be created for your own user';
  end if;
  if new.role is distinct from 'buyer' then
    raise exception 'Only admins can create non-buyer profiles';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_no_escalation_on_insert on public.profiles;
create trigger trg_profiles_no_escalation_on_insert
  before insert on public.profiles
  for each row execute function public.prevent_role_escalation_on_insert();
