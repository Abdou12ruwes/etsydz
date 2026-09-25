-- ============================================================================
-- Etsydz Market Intelligence: aggregated, public-safe marketplace analytics.
-- Run in Supabase Dashboard > SQL Editor (as postgres). Idempotent.
-- One SECURITY DEFINER function returns JSON aggregates only: no user ids,
-- no emails, no messages, no orders, no browsing history. Eligible rows are
-- published/active products of approved open stores ONLY. No RLS changed.
-- No fake data. No new tables (derives from existing event tables).
-- Indexes added for the time-window aggregations.
-- ============================================================================

create index if not exists idx_buy_clicks_product_created
  on public.buy_clicks (product_id, created_at desc);
create index if not exists idx_favorites_product_created
  on public.favorites (product_id, created_at desc);
create index if not exists idx_reviews_product_created
  on public.reviews (product_id, created_at desc);

-- Trending score (documented, deterministic, no manipulation):
--   score = recent_views * 1
--         + recent_clicks * 3
--         + recent_favorites * 2
--         + recent_reviews * 4
--         + growth_bonus
-- where recent_* cover [now - days, now) and growth_bonus compares with the
-- previous equal-length window: +10 when recent views exceed 1.5x the
-- previous window (and previous > 0), +5 for fresh heat (previous = 0 and
-- recent views >= 5). Lifetime totals never rank alone: every term except
-- the approved-review count/average is windowed.
create or replace function public.market_intelligence(p_days int default 7, p_type text default 'all')
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days int;
  v_type text;
  v_since timestamptz;
  v_prev_since timestamptz;
  result json;
begin
  v_days := case when p_days in (1, 7, 30, 90) then p_days else 7 end;
  v_type := case when p_type in ('digital', 'physical') then p_type else 'all' end;
  v_since := now() - (v_days || ' days')::interval;
  v_prev_since := now() - ((v_days * 2) || ' days')::interval;

  with eligible as (
    select
      p.id, p.title, p.slug, p.price, p.currency, p.image_url,
      p.product_type, p.category_id, p.seller_id, p.created_at
    from public.products p
    join public.sellers s on s.id = p.seller_id
    where p.status = 'published'
      and p.deleted_at is null
      and p.is_archived = false
      and s.status = 'approved'
      and s.closed_at is null
      and (v_type = 'all' or p.product_type = v_type)
  ),
  stats as (
    select
      e.*,
      (select count(*) from public.product_views v where v.product_id = e.id and v.created_at >= v_since) as views,
      (select count(*) from public.product_views v where v.product_id = e.id and v.created_at >= v_prev_since and v.created_at < v_since) as prev_views,
      (select count(*) from public.buy_clicks c where c.product_id = e.id and c.created_at >= v_since) as clicks,
      (select count(*) from public.favorites f where f.product_id = e.id and f.created_at >= v_since) as favs,
      (select count(*) from public.reviews r where r.product_id = e.id and r.status = 'approved' and r.created_at >= v_since) as reviews,
      (select count(*) from public.reviews r where r.product_id = e.id and r.status = 'approved') as reviews_total,
      (select coalesce(round(avg(r.rating)::numeric, 1), 0) from public.reviews r where r.product_id = e.id and r.status = 'approved') as avg_rating,
      (select count(*) > 0 from public.flash_deals d where d.product_id = e.id and d.status = 'active' and d.starts_at <= now() and d.ends_at > now()) as in_deal
    from eligible e
  ),
  scored as (
    select
      s.*,
      (
        s.views * 1 + s.clicks * 3 + s.favs * 2 + s.reviews * 4
        + case
            when s.prev_views > 0 and s.views > s.prev_views * 1.5 then 10
            when s.prev_views = 0 and s.views >= 5 then 5
            else 0
          end
      ) as score
    from stats s
  )
  select json_build_object(
    'days', v_days,
    'type', v_type,
    'generated_at', now(),
    'marketplace', (
      select json_build_object(
        'totalProducts', (select count(*) from eligible),
        'digitalProducts', (select count(*) from eligible where product_type = 'digital'),
        'materialProducts', (select count(*) from eligible where product_type = 'physical'),
        'totalSellers', (select count(distinct seller_id) from eligible),
        'totalStores', (select count(distinct seller_id) from eligible)
      )
    ),
    'trendingProducts', (
      select coalesce(json_agg(t order by t.score desc), '[]'::json)
      from (select id, title, slug, price, currency, image_url, product_type, seller_id, stock_quantity, discount_price, views, clicks, favs, reviews_total, avg_rating, in_deal, score from scored order by score desc limit 12) t
    ),
    'topProducts', (
      select coalesce(json_agg(t order by t.views desc), '[]'::json)
      from (select id, title, slug, price, currency, image_url, product_type, seller_id, stock_quantity, discount_price, views, clicks, favs, reviews_total, avg_rating, in_deal, score from scored order by views desc limit 12) t
    ),
    'topCategories', (
      select coalesce(json_agg(t order by t.views desc), '[]'::json)
      from (
        select
          c.id, c.slug,
          coalesce(c.name_en, c.slug) as name,
          count(distinct s.id) as products,
          coalesce(sum(s.views), 0) as views,
          coalesce(sum(s.clicks), 0) as clicks,
          coalesce(sum(s.favs), 0) as favs
        from (select distinct category_id from eligible where category_id is not null) ec
        join public.categories c on c.id = ec.category_id
        left join scored s on s.category_id = c.id
        group by c.id, c.slug, c.name_en
        order by views desc
        limit 10
      ) t
    ),
    'typePerformance', (
      select json_build_object(
        'digital', (select json_build_object('products', count(*), 'views', coalesce(sum(views), 0), 'clicks', coalesce(sum(clicks), 0), 'favs', coalesce(sum(favs), 0)) from scored where product_type = 'digital'),
        'material', (select json_build_object('products', count(*), 'views', coalesce(sum(views), 0), 'clicks', coalesce(sum(clicks), 0), 'favs', coalesce(sum(favs), 0)) from scored where product_type = 'physical')
      )
    ),
    'priceRanges', (
      select coalesce(json_agg(t), '[]'::json)
      from (
        select r.label, r.products, r.views from (
          values
            ('free', 0::numeric, 0::numeric),
            ('p1_999', 1::numeric, 999::numeric),
            ('p1000_4999', 1000::numeric, 4999::numeric),
            ('p5000_9999', 5000::numeric, 9999::numeric),
            ('p10000_plus', 10000::numeric, null)
        ) as r(label, lo, hi)
        left join lateral (
          select count(*) as products, coalesce(sum(s.views), 0) as views
          from scored s
          where (r.lo = 0 and s.price = 0)
             or (r.lo > 0 and s.price >= r.lo and (r.hi is null or s.price <= r.hi))
        ) agg on true
        order by r.lo
      ) t
    ),
    'flashDeals', (
      select json_build_object(
        'active', count(*),
        'products', count(distinct product_id)
      )
      from public.flash_deals
      where status = 'active' and starts_at <= now() and ends_at > now()
    ),
    'daily', (
      select coalesce(json_agg(t order by t.day), '[]'::json)
      from (
        select
          to_char(d.day, 'YYYY-MM-DD') as day,
          (select count(*) from public.product_views v where v.created_at >= d.day and v.created_at < d.day + interval '1 day') as views,
          (select count(*) from public.buy_clicks c where c.created_at >= d.day and c.created_at < d.day + interval '1 day') as clicks
        from (select date_trunc('day', now()) - (generate_series(0, least(v_days, 90) - 1) || ' days')::interval as day) d
      ) t
    )
  ) into result;

  return result;
end;
$$;

grant execute on function public.market_intelligence(int, text) to anon, authenticated;
