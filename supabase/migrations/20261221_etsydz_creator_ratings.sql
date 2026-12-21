-- Creator profile ratings: real averages from real user ratings.
-- One rating per (creator, user), 1..5 stars, public read, owner writes own.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.

create table if not exists public.creator_ratings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creator_id, user_id)
);

drop trigger if exists trg_creator_ratings_updated_at on public.creator_ratings;
create trigger trg_creator_ratings_updated_at
  before update on public.creator_ratings
  for each row execute function public.set_updated_at();

alter table public.creator_ratings enable row level security;

drop policy if exists "creator_ratings_select_public" on public.creator_ratings;
create policy "creator_ratings_select_public"
  on public.creator_ratings for select
  using (true);

drop policy if exists "creator_ratings_insert_own" on public.creator_ratings;
create policy "creator_ratings_insert_own"
  on public.creator_ratings for insert
  with check (user_id = auth.uid());

drop policy if exists "creator_ratings_update_own" on public.creator_ratings;
create policy "creator_ratings_update_own"
  on public.creator_ratings for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "creator_ratings_delete_own" on public.creator_ratings;
create policy "creator_ratings_delete_own"
  on public.creator_ratings for delete
  using (user_id = auth.uid());

drop policy if exists "creator_ratings_admin_all" on public.creator_ratings;
create policy "creator_ratings_admin_all"
  on public.creator_ratings for all
  using (public.is_admin())
  with check (public.is_admin());

create index if not exists idx_creator_ratings_creator on public.creator_ratings (creator_id);
