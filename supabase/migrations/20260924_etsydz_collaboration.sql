-- ============================================================================
-- Etsydz Collaboration: opportunity posts + applications.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- Model: any authenticated user may post an opportunity; applicants apply;
-- creator accepts/rejects; acceptance links a conversation via the existing
-- messaging tables (no duplicate messaging system). No money movement.
-- No existing tables altered except the notifications type list (extended,
-- never narrowed). No RLS weakened. No fake data.
-- ============================================================================

create table if not exists public.collaboration_posts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid references public.sellers (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  description text not null check (char_length(description) between 1 and 5000),
  collaboration_type text not null check (collaboration_type in (
    'partnership', 'designer', 'developer', 'marketing', 'content',
    'photography', 'video', 'supplier', 'distributor', 'reseller', 'other'
  )),
  product_type text check (product_type is null or product_type in ('digital', 'physical')),
  category_id uuid references public.categories (id) on delete set null,
  budget_min numeric(12, 2) check (budget_min is null or budget_min >= 0),
  budget_max numeric(12, 2) check (budget_max is null or budget_max >= 0),
  currency text not null default 'DZD',
  location text,
  remote_allowed boolean not null default true,
  status text not null default 'open' check (status in (
    'open', 'paused', 'closed', 'expired', 'removed'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz,
  check (budget_max is null or budget_min is null or budget_max >= budget_min)
);

create table if not exists public.collaboration_applications (
  id uuid primary key default gen_random_uuid(),
  collaboration_id uuid not null references public.collaboration_posts (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  proposed_budget numeric(12, 2) check (proposed_budget is null or proposed_budget >= 0),
  status text not null default 'pending' check (status in (
    'pending', 'accepted', 'rejected', 'withdrawn'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One active (pending) application per applicant/collaboration.
create unique index if not exists idx_collab_apps_one_pending
  on public.collaboration_applications (collaboration_id, applicant_id)
  where status = 'pending';

drop trigger if exists trg_collab_posts_updated_at on public.collaboration_posts;
create trigger trg_collab_posts_updated_at
  before update on public.collaboration_posts
  for each row execute function public.set_updated_at();

drop trigger if exists trg_collab_apps_updated_at on public.collaboration_applications;
create trigger trg_collab_apps_updated_at
  before update on public.collaboration_applications
  for each row execute function public.set_updated_at();

alter table public.collaboration_posts enable row level security;
alter table public.collaboration_applications enable row level security;

-- Public: open, unexpired posts only. No contact details stored on posts.
drop policy if exists "collab_posts_select_public" on public.collaboration_posts;
create policy "collab_posts_select_public"
  on public.collaboration_posts for select
  to anon, authenticated
  using (
    status = 'open'
    and (expires_at is null or expires_at > now())
  );

-- Creators manage their own posts (admin bypasses via admin_all).
drop policy if exists "collab_posts_insert_own" on public.collaboration_posts;
create policy "collab_posts_insert_own"
  on public.collaboration_posts for insert
  to authenticated
  with check (creator_id = auth.uid());

drop policy if exists "collab_posts_update_own" on public.collaboration_posts;
create policy "collab_posts_update_own"
  on public.collaboration_posts for update
  to authenticated
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());

drop policy if exists "collab_posts_delete_own" on public.collaboration_posts;
create policy "collab_posts_delete_own"
  on public.collaboration_posts for delete
  to authenticated
  using (creator_id = auth.uid());

drop policy if exists "collab_posts_admin_all" on public.collaboration_posts;
create policy "collab_posts_admin_all"
  on public.collaboration_posts for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Applications: applicant reads own; creator reads applications to own posts.
drop policy if exists "collab_apps_select" on public.collaboration_applications;
create policy "collab_apps_select"
  on public.collaboration_applications for select
  to authenticated
  using (
    applicant_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.collaboration_posts p
      where p.id = collaboration_id
        and p.creator_id = auth.uid()
    )
  );

drop policy if exists "collab_apps_insert_own" on public.collaboration_applications;
create policy "collab_apps_insert_own"
  on public.collaboration_applications for insert
  to authenticated
  with check (applicant_id = auth.uid());

-- No client update/delete on applications: accept/reject/withdraw go
-- through server APIs that enforce the state machine.
drop policy if exists "collab_apps_admin_all" on public.collaboration_applications;
create policy "collab_apps_admin_all"
  on public.collaboration_applications for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Notifications: collaboration event types.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type in (
    'follow', 'review', 'buy_click',
    'product_published', 'product_unpublished', 'product_status',
    'store_approved', 'store_rejected', 'store_suspended', 'store_reopened',
    'message', 'conversation_closed', 'order_update',
    'complaint_new', 'complaint_update',
    'low_stock', 'out_of_stock',
    'collab_application', 'collab_accepted', 'collab_rejected'
  ));

create index if not exists idx_collab_posts_status on public.collaboration_posts (status, expires_at desc);
create index if not exists idx_collab_posts_creator on public.collaboration_posts (creator_id);
create index if not exists idx_collab_posts_type on public.collaboration_posts (collaboration_type);
create index if not exists idx_collab_posts_ptype on public.collaboration_posts (product_type);
create index if not exists idx_collab_posts_category on public.collaboration_posts (category_id);
create index if not exists idx_collab_apps_collab on public.collaboration_applications (collaboration_id, status);
create index if not exists idx_collab_apps_applicant on public.collaboration_applications (applicant_id);
