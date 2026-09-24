-- ============================================================================
-- Etsydz schema verification queries.
-- Run after the initial-schema migration in Supabase Dashboard > SQL Editor.
-- Every query is read-only.
-- ============================================================================

-- 1. Tables: expect 10 rows -----------------------------------------------------
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'profiles', 'sellers', 'categories', 'products', 'product_views',
    'buy_clicks', 'favorites', 'follows', 'reviews', 'reports'
  )
order by table_name;

-- 2. RLS enabled: expect 10 rows, all true ---------------------------------------
select tablename as table_name, rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in (
    'profiles', 'sellers', 'categories', 'products', 'product_views',
    'buy_clicks', 'favorites', 'follows', 'reviews', 'reports'
  )
order by tablename;

-- 3. RLS policies per table: expect 35 rows ---------------------------------------
select tablename as table_name, policyname as policy_name,
       permissive, roles, cmd as command
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 4. Foreign keys ------------------------------------------------------------------
select conrelid::regclass as table_name, conname as constraint_name,
       pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f'
  and connamespace = 'public'::regnamespace
order by table_name, constraint_name;

-- 5. Unique + check constraints -------------------------------------------------------
select conrelid::regclass as table_name, conname as constraint_name,
       case contype when 'u' then 'unique' when 'c' then 'check' when 'p' then 'pk' end as type,
       pg_get_constraintdef(oid) as definition
from pg_constraint
where contype in ('u', 'c', 'p')
  and connamespace = 'public'::regnamespace
order by table_name, constraint_name;

-- 6. Indexes ------------------------------------------------------------------------------
select tablename as table_name, indexname as index_name,
       indexdef as definition
from pg_indexes
where schemaname = 'public'
order by tablename, indexname;

-- 7. Helper functions -----------------------------------------------------------------------
select proname as function_name
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('is_admin', 'is_seller_owner', 'is_product_owner',
                  'set_updated_at', 'prevent_privilege_escalation')
order by proname;

-- 8. Demo categories: expect 6 rows --------------------------------------------------------------
select slug, name_ar, name_fr, name_en
from public.categories
order by slug;
