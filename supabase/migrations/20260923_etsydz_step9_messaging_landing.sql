-- ============================================================================
-- Etsydz Phase 9: messaging, orders foundation, landing pages, LP analytics.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- New tables: orders, conversations, messages, landing_pages,
-- landing_page_events. notifications type list extended (message,
-- conversation_closed, order_update). No existing tables altered except
-- the notifications CHECK. No RLS weakened. No fake data.
-- ============================================================================

-- 1. Orders foundation (no payment processing; external checkout continues) ----
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.sellers (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'DZD',
  status text not null default 'PENDING'
    check (status in ('PENDING', 'PAID', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'DISPUTED')),
  payment_reference text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  cancelled_at timestamptz
);

-- 2. Conversations (one open thread per buyer/seller/product) ----------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.sellers (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create unique index if not exists idx_conversations_open_unique
  on public.conversations (buyer_id, seller_id, product_id)
  where status = 'open';

-- 3. Messages (plain text, immutable except read/deleted markers) ----------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  deleted_at timestamptz
);

-- 4. Landing pages (structured sections only, no arbitrary HTML/JS) -----------------------
create table if not exists public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  slug text not null unique,
  title text not null,
  description text,
  hero_image text,
  gallery text[] not null default '{}',
  benefits text[] not null default '{}',
  faq jsonb not null default '[]',
  cta_text text,
  cta_destination text
    check (cta_destination is null or cta_destination = 'checkout' or cta_destination like 'https://%'),
  sections jsonb not null default '{}',
  theme text not null default 'default',
  meta_pixel_id text
    check (meta_pixel_id is null or meta_pixel_id ~ '^[0-9]{8,20}$'),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Landing page analytics events --------------------------------------------------------------
create table if not exists public.landing_page_events (
  id uuid primary key default gen_random_uuid(),
  landing_page_id uuid not null references public.landing_pages (id) on delete cascade,
  event text not null check (event in ('view', 'view_content', 'cta_click', 'checkout_init', 'purchase')),
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. Notifications: extend type list (message, conversation_closed, order_update) ---
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type in (
    'follow', 'review', 'buy_click',
    'product_published', 'product_unpublished', 'product_status',
    'store_approved', 'store_rejected', 'store_suspended', 'store_reopened',
    'message', 'conversation_closed', 'order_update'
  ));

-- 7. updated_at triggers for new tables with that column ----------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_landing_pages_updated_at on public.landing_pages;
create trigger trg_landing_pages_updated_at
  before update on public.landing_pages
  for each row execute function public.set_updated_at();

-- 8. Message immutability: only read_at/deleted_at may change (admins/service bypass).
create or replace function public.protect_message_content()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.conversation_id is distinct from old.conversation_id
    or new.sender_id is distinct from old.sender_id
    or new.body is distinct from old.body
    or new.created_at is distinct from old.created_at then
    raise exception 'Message content is immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_messages_immutable on public.messages;
create trigger trg_messages_immutable
  before update on public.messages
  for each row execute function public.protect_message_content();

-- 9. Participant helper ------------------------------------------------------------------
create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversations c
    left join public.sellers s on s.id = c.seller_id
    where c.id = p_conversation_id
      and (c.buyer_id = auth.uid() or s.user_id = auth.uid())
  );
$$;

-- 10. RLS ----------------------------------------------------------------------------------
alter table public.orders enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.landing_pages enable row level security;
alter table public.landing_page_events enable row level security;

-- 10.1 orders: buyer reads own, seller reads own-store, buyer creates PENDING.
drop policy if exists "orders_select_participant" on public.orders;
create policy "orders_select_participant"
  on public.orders for select
  to authenticated
  using (
    buyer_id = auth.uid()
    or public.is_admin()
    or public.is_seller_owner(seller_id)
  );

drop policy if exists "orders_insert_buyer" on public.orders;
create policy "orders_insert_buyer"
  on public.orders for insert
  to authenticated
  with check (buyer_id = auth.uid() and status = 'PENDING');

drop policy if exists "orders_admin_all" on public.orders;
create policy "orders_admin_all"
  on public.orders for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 10.2 conversations: participant read; NO client insert/update/delete (API only).
drop policy if exists "conversations_select_participant" on public.conversations;
create policy "conversations_select_participant"
  on public.conversations for select
  to authenticated
  using (public.is_conversation_participant(id) or public.is_admin());

drop policy if exists "conversations_admin_all" on public.conversations;
create policy "conversations_admin_all"
  on public.conversations for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 10.3 messages: participant read; recipients mark read; NO client insert/delete.
drop policy if exists "messages_select_participant" on public.messages;
create policy "messages_select_participant"
  on public.messages for select
  to authenticated
  using (public.is_conversation_participant(conversation_id) or public.is_admin());

drop policy if exists "messages_update_recipient" on public.messages;
create policy "messages_update_recipient"
  on public.messages for update
  to authenticated
  using (public.is_conversation_participant(conversation_id))
  with check (public.is_conversation_participant(conversation_id));

drop policy if exists "messages_admin_all" on public.messages;
create policy "messages_admin_all"
  on public.messages for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 10.4 landing_pages: public read when published; owners manage; admin all.
drop policy if exists "landing_select_public" on public.landing_pages;
create policy "landing_select_public"
  on public.landing_pages for select
  to anon, authenticated
  using (is_published = true or public.is_admin() or public.is_seller_owner(seller_id));

drop policy if exists "landing_insert_own" on public.landing_pages;
create policy "landing_insert_own"
  on public.landing_pages for insert
  to authenticated
  with check (public.is_seller_owner(seller_id));

drop policy if exists "landing_update_own" on public.landing_pages;
create policy "landing_update_own"
  on public.landing_pages for update
  to authenticated
  using (public.is_seller_owner(seller_id))
  with check (public.is_seller_owner(seller_id));

drop policy if exists "landing_delete_own" on public.landing_pages;
create policy "landing_delete_own"
  on public.landing_pages for delete
  to authenticated
  using (public.is_seller_owner(seller_id));

drop policy if exists "landing_admin_all" on public.landing_pages;
create policy "landing_admin_all"
  on public.landing_pages for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 10.5 landing_page_events: open insert (analytics pattern); owner/admin read.
drop policy if exists "lp_events_insert_any" on public.landing_page_events;
create policy "lp_events_insert_any"
  on public.landing_page_events for insert
  to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists "lp_events_select_owner" on public.landing_page_events;
create policy "lp_events_select_owner"
  on public.landing_page_events for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.landing_pages lp
      where lp.id = landing_page_id
        and public.is_seller_owner(lp.seller_id)
    )
  );

-- 11. Indexes -------------------------------------------------------------------------------
create index if not exists idx_conversations_buyer on public.conversations (buyer_id, status);
create index if not exists idx_conversations_seller on public.conversations (seller_id, status);
create index if not exists idx_conversations_product on public.conversations (product_id);
create index if not exists idx_messages_conversation on public.messages (conversation_id, created_at);
create index if not exists idx_messages_sender on public.messages (sender_id);
create index if not exists idx_orders_buyer on public.orders (buyer_id);
create index if not exists idx_orders_seller on public.orders (seller_id);
create index if not exists idx_orders_product on public.orders (product_id);
create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_landing_seller on public.landing_pages (seller_id);
create index if not exists idx_landing_published on public.landing_pages (is_published);
create index if not exists idx_lp_events_landing on public.landing_page_events (landing_page_id, created_at desc);
