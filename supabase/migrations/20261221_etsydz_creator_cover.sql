-- Add optional cover image to creator profiles.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.

alter table public.creators
  add column if not exists cover_url text;

-- Safe URL check (matches existing image URL safety pattern when available).
do $$
begin
  if exists (select 1 from pg_proc where proname = 'is_safe_image_url') then
    if not exists (select 1 from pg_constraint where conname = 'creators_cover_url_safe') then
      alter table public.creators
        add constraint creators_cover_url_safe
        check (public.is_safe_image_url(cover_url));
    end if;
  end if;
end
$$;
