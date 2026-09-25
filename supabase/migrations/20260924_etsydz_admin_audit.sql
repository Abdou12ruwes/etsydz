-- ============================================================================
-- Etsydz admin deletion audit log.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- New table ONLY: admin_audit_logs (who deleted what and when).
-- No existing tables, columns, FKs, or RLS policies are modified.
-- Writes go ONLY through server API routes (service_role): no client
-- insert/update/delete policies exist. Admins read via admin-only SELECT.
-- ============================================================================

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles (id) on delete set null,
  entity_type text not null check (entity_type in ('product', 'store', 'account')),
  entity_id uuid not null,
  entity_name text,
  reason text,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs enable row level security;

-- Admins read the audit trail. No client writes (server API only).
drop policy if exists "audit_select_admin" on public.admin_audit_logs;
create policy "audit_select_admin"
  on public.admin_audit_logs for select
  to authenticated
  using (public.is_admin());

create index if not exists idx_audit_created on public.admin_audit_logs (created_at desc);
create index if not exists idx_audit_entity on public.admin_audit_logs (entity_type, entity_id);
create index if not exists idx_audit_admin on public.admin_audit_logs (admin_id);
