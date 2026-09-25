-- ============================================================================
-- Etsydz Security Fix L-6: atomic download-quota claim (TOCTOU fix).
--
-- Root cause: /api/downloads/request ran COUNT then INSERT as two
-- separate statements, so N concurrent requests could all observe the
-- same pre-limit count and all insert, overshooting the max-3 quota.
-- No transaction, lock, or uniqueness bound serialized the sequence.
--
-- Fix: SECURITY DEFINER RPC claim_product_download(p_product_id) that
-- performs lock -> re-validate -> count -> insert -> return-remaining
-- atomically in one transaction. pg_advisory_xact_lock() on a key
-- derived from (caller, product) serializes concurrent claims for the
-- same user/product (transaction-scoped: auto-released at COMMIT or on
-- error), while different products hash to different keys and never
-- block each other.
--
-- Identity: the claimant is ALWAYS auth.uid() — there is no user-id
-- parameter to spoof, so the RPC can never claim another user's quota.
-- The API calls it through a user-scoped client (anon key + caller
-- Bearer token), and direct authenticated calls are equally safe
-- because eligibility is re-enforced inside. EXECUTE is granted to
-- authenticated only (never anon); service_role bypasses grants as
-- before but the API no longer needs it for the claim itself.
--
-- Eligibility mirrors the API (free + published + active product of an
-- approved open store) so direct RPC invocation cannot mint downloads
-- for ineligible products. Quota errors raise 'limit-reached' and
-- eligibility failures raise 'not-eligible'; the API maps these to
-- controlled 403 responses without exposing internals.
--
-- Existing rows untouched; no RLS/policy changes; no other tables.
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

create or replace function public.claim_product_download(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_seller_id uuid;
  v_count integer;
  v_remaining integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'not-authenticated';
  end if;
  if p_product_id is null then
    raise exception 'bad-request';
  end if;

  -- Serialize claims for this (user, product) pair. Transaction-scoped:
  -- released automatically at COMMIT/ROLLBACK, never held across calls.
  perform pg_advisory_xact_lock(hashtext(v_user_id::text || ':' || p_product_id::text));

  -- Re-validate eligibility while holding the lock (never trust a prior
  -- API-side check alone: direct RPC callers skip the API entirely).
  select p.seller_id into v_seller_id
  from public.products as p
  where p.id = p_product_id
    and p.status = 'published'
    and p.deleted_at is null
    and p.is_archived = false
    and p.price = 0
    and p.file_path is not null;
  if v_seller_id is null then
    raise exception 'not-eligible';
  end if;
  if not exists (
    select 1 from public.sellers as s
    where s.id = v_seller_id
      and s.status = 'approved'
      and s.closed_at is null
  ) then
    raise exception 'not-eligible';
  end if;

  select count(*) into v_count
  from public.product_downloads as d
  where d.product_id = p_product_id
    and d.user_id = v_user_id;
  if v_count >= 3 then
    raise exception 'limit-reached';
  end if;

  insert into public.product_downloads (product_id, user_id)
  values (p_product_id, v_user_id);

  v_remaining := 3 - v_count - 1;
  return jsonb_build_object('remaining', v_remaining);
end;
$$;

revoke all on function public.claim_product_download(uuid) from public, anon;
grant execute on function public.claim_product_download(uuid) to authenticated;
