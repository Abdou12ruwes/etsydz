-- ============================================================================
-- Etsydz Security Fix L-7: message read/delete marker authorization.
--
-- Root cause: protect_message_content() pins conversation_id/sender_id/
-- body/created_at but explicitly permits read_at/deleted_at changes by
-- ANY conversation participant, and RLS controls rows, not columns. A
-- participant could therefore mark their OWN sent messages read (false
-- receipts), un-read or forge read_at timestamps, and set deleted_at on
-- any message via direct PostgREST UPDATE. The application itself only
-- ever marks received messages read once (messages/[id] page) and never
-- writes deleted_at at all.
--
-- Fix (new trigger; the applied protect_message_content() is untouched):
--   * read_at may transition NULL -> timestamp, and ONLY by a
--     participant who is not the sender (receiver-first-read). The
--     stored value is always server now(), never client-supplied, so
--     historical/future timestamps cannot be forged; re-marking and
--     un-reading are rejected.
--   * deleted_at is frozen for normal users (set or clear): no
--     legitimate application writer exists.
--   * Service role / SQL Editor (auth.uid() null) and admins
--     (is_admin()) bypass, preserving send/close/cron flows and admin
--     management. Participant checks use is_conversation_participant()
--     with auth.uid(), never client-supplied ids. RLS, APIs, UI and
--     existing rows untouched (future-writes-only).
--
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- ============================================================================

create or replace function public.protect_message_markers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL Editor and admins bypass, exactly like the
  -- existing guards in this schema.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  -- No legitimate writer exists: normal users may never touch deleted_at.
  if new.deleted_at is distinct from old.deleted_at then
    raise exception 'Message deletion is not permitted';
  end if;
  -- Receiver-first-read only; timestamp is always server now().
  if new.read_at is distinct from old.read_at then
    if old.read_at is not null then
      raise exception 'Message read state is final';
    end if;
    if new.sender_id = auth.uid() then
      raise exception 'Senders cannot mark their own messages read';
    end if;
    if not public.is_conversation_participant(new.conversation_id) then
      raise exception 'Not a conversation participant';
    end if;
    new.read_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_messages_markers on public.messages;
create trigger trg_messages_markers
  before update on public.messages
  for each row execute function public.protect_message_markers();
