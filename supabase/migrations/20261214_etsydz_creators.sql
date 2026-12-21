-- ============================================================================
-- Etsydz Creator profiles: public profiles for users who create digital
-- products (photo, name, skills, projects, contact).
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Model: one profile per user, publicly readable while active, only the
-- owner (or an admin) can write it. Contact happens through the details the
-- owner chooses to publish (email / social links) — no new messaging tables,
-- no money movement, no existing tables altered.
-- ============================================================================

create table if not exists public.creators (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  display_name text not null check (char_length(display_name) between 2 and 80),
  headline text check (headline is null or char_length(headline) <= 140),
  bio text check (bio is null or char_length(bio) <= 1000),
  avatar_url text,
  skills text[] not null default '{}' check (cardinality(skills) <= 10),
  projects jsonb not null default '[]'
    check (jsonb_typeof(projects) = 'array' and char_length(projects::text) <= 60000),
  contact_email text check (contact_email is null or contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  social_facebook text check (social_facebook is null or social_facebook ~ '^https://'),
  social_tiktok text check (social_tiktok is null or social_tiktok ~ '^https://'),
  social_instagram text check (social_instagram is null or social_instagram ~ '^https://'),
  social_youtube text check (social_youtube is null or social_youtube ~ '^https://'),
  -- Every save re-promotes the profile: newest saves surface on top as ads.
  boosted_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Upgrade path: the table may already exist from an earlier run of this
-- migration, so add anything that is missing instead of relying on CREATE.
alter table public.creators
  add column if not exists social_facebook text
    check (social_facebook is null or social_facebook ~ '^https://'),
  add column if not exists social_tiktok text
    check (social_tiktok is null or social_tiktok ~ '^https://'),
  add column if not exists social_instagram text
    check (social_instagram is null or social_instagram ~ '^https://'),
  add column if not exists social_youtube text
    check (social_youtube is null or social_youtube ~ '^https://'),
  add column if not exists boosted_at timestamptz not null default now();

-- Old builds used a whatsapp column; the contact model is email + socials now.
alter table public.creators drop column if exists whatsapp;

-- Older runs capped projects at 30KB; photos need more room.
alter table public.creators drop constraint if exists creators_projects_check;
alter table public.creators add constraint creators_projects_check
  check (jsonb_typeof(projects) = 'array' and char_length(projects::text) <= 60000);

-- Keep updated_at honest on every update, and re-boost the profile so a
-- fresh save always surfaces it on top (the "ad" behaviour).
create or replace function public.touch_creator() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  new.updated_at = now();
  new.boosted_at = now();
  return new;
end;
$$;

drop trigger if exists creators_touch on public.creators;
create trigger creators_touch before update on public.creators
  for each row execute function public.touch_creator();

-- Directory listing: boosted (recently saved) creators first, newest first.
-- (Recreate: an earlier run may have created this name on created_at.)
drop index if exists idx_creators_active;
create index idx_creators_active on public.creators (status, boosted_at desc);

alter table public.creators enable row level security;

-- Public read for active profiles; the owner always sees their own row
-- (even hidden); admins can see everything.
drop policy if exists "creators public read" on public.creators;
create policy "creators public read" on public.creators
  for select using (status = 'active' or user_id = auth.uid() or public.is_admin());

-- One profile per signed-in user, and only for themselves.
drop policy if exists "creators insert own" on public.creators;
create policy "creators insert own" on public.creators
  for insert with check (user_id = auth.uid());

-- Owners (and admins) may update; the row cannot be reassigned to someone else.
drop policy if exists "creators update own" on public.creators;
create policy "creators update own" on public.creators
  for update using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid());

drop policy if exists "creators delete own" on public.creators;
create policy "creators delete own" on public.creators
  for delete using (user_id = auth.uid());
