-- ============================================================================
-- Etsydz Security Fix L-2: bound reviews.comment length at the database.
--
-- Root cause: reviews.comment is unbounded text with no CHECK constraint.
-- The UI caps input at 1000 characters (ReviewSection textarea
-- maxLength), but any authenticated user could bypass it with a direct
-- PostgREST INSERT/UPDATE of arbitrary size (RLS constrains ownership
-- and status only), enabling database/storage/payload abuse.
--
-- Fix: CHECK (comment is null or char_length(comment) <= 1000), matching
-- the existing UI limit exactly so legitimate UX is byte-for-byte
-- preserved. Rating-only reviews (NULL comment) stay allowed.
--
-- Safety: audited 2026-09-25 — the reviews table is currently empty, so
-- the constraint validates instantly with no scan cost and no existing
-- rows to violate it; NOT VALID is therefore unnecessary. No RLS,
-- status, rating, ownership, or application logic touched. No data
-- rewritten.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'reviews_comment_max_length'
  ) then
    alter table public.reviews
      add constraint reviews_comment_max_length check (
        comment is null or char_length(comment) <= 1000
      );
  end if;
end
$$;
