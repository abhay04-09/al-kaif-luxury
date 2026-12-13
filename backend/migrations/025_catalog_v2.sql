-- 025: collections, fixed product addresses, Excel import, marketplace
-- orders, coupons and the shop-wide reviews page.
--
-- Run 025_backup_first.sql before this, in the Supabase SQL editor.
--
-- Everything here only ADDS: the website and Worker that are live today keep
-- working unchanged after it runs. (The renaming of order statuses is separate,
-- in 026, and is run on the day the new Worker goes live.)
--
-- Safe to run twice.

begin;

-- ---------------------------------------------------------------- 1. product addresses

-- A product's web address used to be worked out from its name every time, in
-- newest-first order: a new piece with an old piece's name took that address,
-- and renaming a piece moved it. The address is now stored and never changes
-- by itself.
alter table products add column if not exists slug text;

-- Backfilled exactly as the website worked them out, so every link already
-- shared or indexed by Google keeps opening the same piece.
with live as (
  select id,
         coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(name)), '[^a-z0-9]+', '-', 'g')), ''), id) as base,
         row_number() over (
           partition by coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(name)), '[^a-z0-9]+', '-', 'g')), ''), id)
           order by created_at desc, id asc
         ) as n
    from products
   where archived = false and slug is null
)
update products p
   set slug = case when live.n = 1 then live.base
                   else live.base || '-' || trim(both '-' from regexp_replace(lower(p.id), '[^a-z0-9]+', '-', 'g')) end
  from live
 where p.id = live.id;

-- Archived pieces are not shown, but still need an address of their own.
update products p
   set slug = case
     when exists (
       select 1 from products q
        where q.slug = coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(p.name)), '[^a-z0-9]+', '-', 'g')), ''), p.id)
     )
     then coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(p.name)), '[^a-z0-9]+', '-', 'g')), ''), p.id)
          || '-' || trim(both '-' from regexp_replace(lower(p.id), '[^a-z0-9]+', '-', 'g'))
     else coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(p.name)), '[^a-z0-9]+', '-', 'g')), ''), p.id)
   end
 where p.slug is null;

create unique index if not exists products_slug_key on products (slug);

-- An address a piece used to have. Opening it sends the visitor, and Google,
-- on to the piece's address today (a permanent, 301 redirect).
create table if not exists product_slug_redirects (
  slug text primary key,
  product_id text not null references products(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- 2. SKUs

-- The Excel import refuses a repeated SKU; the database refuses it too. Only
-- created if the shop has no repeats today — if it has, they are listed at the
-- end of this script and the API still checks every import itself.
do $$
begin
  if not exists (
    select 1 from products where coalesce(sku, '') <> ''
     group by upper(trim(sku)) having count(*) > 1
  ) then
    execute 'create unique index if not exists products_sku_key on products (upper(trim(sku))) where coalesce(sku, '''') <> ''''';
  else
    raise notice 'Repeated SKUs exist: the unique SKU rule was not added. See the list at the end.';
  end if;
end $$;

-- ---------------------------------------------------------------- 3. categories: their own page

alter table categories add column if not exists description text;
alter table categories add column if not exists seo_title text;
alter table categories add column if not exists seo_description text;

-- ---------------------------------------------------------------- 4. collections

-- A category is what a piece IS (one each). A collection is where it is SHOWN
-- (Bridal, Kundan, Festive Offer...): a piece can be in any number of them,
-- and is still one product with one stock count.
create table if not exists collections (
  id text primary key,                 -- the web address: /collections/<id>
  name text not null,
  description text,
  image text,
  seo_title text,
  seo_description text,
  combo_id text references combos(id) on delete set null,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists collection_products (
  collection_id text not null references collections(id) on delete cascade,
  product_id text not null references products(id) on delete cascade,
  position integer not null default 0,
  primary key (collection_id, product_id)
);
create index if not exists collection_products_product_idx on collection_products (product_id);

-- The first collections: one for every jewellery category, and Combo Offers.
insert into collections (id, name, description, sort) values
  ('mangalsutra',   'Mangalsutra',   'Mangalsutras from AL-KAIF, delivered across India.', 1),
  ('earrings',      'Earrings',      'Earrings from AL-KAIF, delivered across India.', 2),
  ('chokers',       'Chokers',       'Chokers and choker sets from AL-KAIF, delivered across India.', 3),
  ('necklace-sets', 'Necklace Sets', 'Necklaces and necklace sets from AL-KAIF, delivered across India.', 4),
  ('chains',        'Chains',        'Chains from AL-KAIF, delivered across India.', 5),
  ('rings',         'Rings',         'Rings from AL-KAIF, delivered across India.', 6),
  ('bracelets',     'Bracelets',     'Bracelets from AL-KAIF, delivered across India.', 7),
  ('bangles',       'Bangles',       'Bangles from AL-KAIF, delivered across India.', 8),
  ('combo-offers',  'Combo Offers',  'Pieces you can pick for an AL-KAIF combo offer.', 9)
on conflict (id) do nothing;

-- Pieces go in by their category, and also by what their name says they are
-- ("... CHOKER NECKLACE" sits in Chokers and in Necklace Sets).
insert into collection_products (collection_id, product_id)
select c.collection_id, p.id
  from products p
  join (values
    ('mangalsutra',   'mangalsutra', '(mangalsutra)'),
    ('earrings',      'earrings',    '(earring|jhumk|stud|bali\M|hoop)'),
    ('chokers',       'choker-set',  '(choker)'),
    ('necklace-sets', 'necklaces',   '(necklace)'),
    ('chains',        'chain',       '(\mchain)'),
    ('rings',         'rings',       '(\mrings?\M)'),
    ('bracelets',     'bracelets',   '(bracelet)'),
    ('bangles',       'bangles',     '(bangle|\mkada)')
  ) as c(collection_id, subcategory, pattern)
    on p.subcategory = c.subcategory or p.name ~* c.pattern
 where p.archived = false
on conflict do nothing;

-- Combo Offers: every piece that can be chosen in a combo on sale today.
insert into collection_products (collection_id, product_id)
select distinct 'combo-offers', p.id
  from products p
  join combos k on k.active
 where p.archived = false
   and (p.id = any (k.product_ids) or p.subcategory = any (k.categories) or p.category = any (k.categories))
on conflict do nothing;

-- In name order inside every collection.
update collection_products cp
   set position = ranked.n
  from (
    select collection_id, product_id,
           row_number() over (partition by collection_id order by lower(p.name), p.id) as n
      from collection_products x join products p on p.id = x.product_id
  ) ranked
 where cp.collection_id = ranked.collection_id and cp.product_id = ranked.product_id;

-- ---------------------------------------------------------------- 5. orders: marketplaces, RTO, coupons

alter table orders add column if not exists channel text not null default 'website';
alter table orders add column if not exists external_order_id text;
alter table orders add column if not exists rto_received_at timestamptz;
alter table orders add column if not exists coupon_code text;

alter table orders drop constraint if exists orders_channel_check;
alter table orders add constraint orders_channel_check
  check (channel in ('website', 'amazon', 'flipkart', 'meesho'));

-- One Amazon order ID can be entered once.
create unique index if not exists orders_channel_external_idx
  on orders (channel, external_order_id) where external_order_id is not null;

-- ---------------------------------------------------------------- 6. coupons

create table if not exists coupons (
  id text primary key,
  code text not null,
  kind text not null check (kind in ('percent', 'flat')),
  value numeric(12,2) not null check (value > 0),
  max_discount_inr numeric(12,2) check (max_discount_inr is null or max_discount_inr > 0),
  min_cart_inr numeric(12,2) not null default 0 check (min_cart_inr >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  total_limit integer check (total_limit is null or total_limit > 0),
  per_customer_limit integer check (per_customer_limit is null or per_customer_limit > 0),
  used_count integer not null default 0,
  combine_offers boolean not null default false,
  combine_combos boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_percent_max check (kind <> 'percent' or value <= 100)
);
create unique index if not exists coupons_code_key on coupons (upper(code));

create table if not exists coupon_redemptions (
  id bigserial primary key,
  coupon_id text not null references coupons(id) on delete cascade,
  order_id text not null unique references orders(id) on delete cascade,
  user_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists coupon_redemptions_coupon_user_idx on coupon_redemptions (coupon_id, user_id);

-- ---------------------------------------------------------------- 7. the reviews page

-- One page of reviews for the whole shop. A review is seen only by its writer
-- and the owner until the owner approves it. (The old per-product reviews
-- table is left as it is; nothing reads it any more.)
create table if not exists store_reviews (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  author_name text not null,
  rating smallint not null check (rating between 1 and 5),
  title text,
  body text not null,
  photos jsonb not null default '[]',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists store_reviews_status_idx on store_reviews (status, pinned desc, created_at desc);
create index if not exists store_reviews_user_idx on store_reviews (user_id);

-- ---------------------------------------------------------------- 8. place_order, extended

-- As before (one transaction: order, lines, stock), and now also:
--  * the status, channel, marketplace order ID and order date can be given;
--  * a coupon is counted in the same transaction, so two people cannot both
--    take its last use. With coupon_strict (cash on delivery) a used-up coupon
--    refuses the order; a card payment already taken is never refused.
-- Called without the new fields — as the Worker live today calls it — it
-- behaves exactly as before.
create or replace function place_order(p_order jsonb, p_items jsonb)
returns jsonb
language plpgsql
as $$
declare
  v_id text := coalesce(p_order->>'id', 'ord-' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || floor(random() * 1000)::int);
  v_number text := 'AK' || nextval('order_number_seq')::text;
  v_item jsonb;
  v_taken boolean;
  v_oversold boolean := false;
  v_user uuid := nullif(p_order->>'user_id', '')::uuid;
  v_coupon coupons%rowtype;
  v_ok boolean;
begin
  if nullif(p_order->>'coupon_id', '') is not null then
    select * into v_coupon from coupons where id = p_order->>'coupon_id' for update;
    if found then
      v_ok := v_coupon.active
        and (v_coupon.expires_at is null or v_coupon.expires_at > now())
        and (v_coupon.total_limit is null or v_coupon.used_count < v_coupon.total_limit)
        and (v_coupon.per_customer_limit is null or v_user is null or
             (select count(*) from coupon_redemptions r
               where r.coupon_id = v_coupon.id and r.user_id = v_user) < v_coupon.per_customer_limit);
      if not v_ok and coalesce((p_order->>'coupon_strict')::boolean, false) then
        raise exception 'COUPON_UNAVAILABLE';
      end if;
    end if;
  end if;

  insert into orders (
    id, order_number, user_id, customer_name, customer_email, customer_phone,
    shipping_address, subtotal_inr, tax_inr, discount_inr, shipping_inr,
    cod_fee_inr, total_inr, total_usd, payment_method, payment_status,
    order_status, razorpay_order_id, razorpay_payment_id, gift_wrapped, notes,
    channel, external_order_id, coupon_code, created_at
  ) values (
    v_id, v_number, v_user,
    p_order->>'customer_name', coalesce(p_order->>'customer_email', ''),
    p_order->>'customer_phone', coalesce(p_order->'shipping_address', '{}'::jsonb),
    (p_order->>'subtotal_inr')::numeric, (p_order->>'tax_inr')::numeric,
    coalesce((p_order->>'discount_inr')::numeric, 0),
    coalesce((p_order->>'shipping_inr')::numeric, 0),
    coalesce((p_order->>'cod_fee_inr')::numeric, 0),
    (p_order->>'total_inr')::numeric, coalesce((p_order->>'total_usd')::numeric, 0),
    p_order->>'payment_method', p_order->>'payment_status',
    coalesce(nullif(p_order->>'order_status', ''), 'Placed'),
    p_order->>'razorpay_order_id', p_order->>'razorpay_payment_id',
    coalesce((p_order->>'gift_wrapped')::boolean, false), p_order->>'notes',
    coalesce(nullif(p_order->>'channel', ''), 'website'),
    nullif(p_order->>'external_order_id', ''),
    nullif(p_order->>'coupon_code', ''),
    coalesce((p_order->>'created_at')::timestamptz, now())
  );

  if v_coupon.id is not null then
    insert into coupon_redemptions (coupon_id, order_id, user_id) values (v_coupon.id, v_id, v_user);
    update coupons set used_count = used_count + 1, updated_at = now() where id = v_coupon.id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into order_items (
      order_id, product_id, product_name, quantity, price_inr, price_usd,
      image, selected_metal, selected_size
    ) values (
      v_id, v_item->>'product_id', v_item->>'product_name',
      (v_item->>'quantity')::int, (v_item->>'price_inr')::numeric,
      coalesce((v_item->>'price_usd')::numeric, 0), v_item->>'image',
      v_item->>'selected_metal', v_item->>'selected_size'
    );
    -- A paid order is never refused for stock: the money is already taken.
    -- It is written, and flagged for the shop instead.
    v_taken := decrement_stock(v_item->>'product_id', (v_item->>'quantity')::int);
    if v_taken is false then
      v_oversold := true;
    end if;
  end loop;

  if v_oversold then
    update orders set oversold = true where id = v_id;
  end if;

  return jsonb_build_object('id', v_id, 'order_number', v_number, 'oversold', v_oversold);
exception
  when unique_violation then
    if sqlerrm like '%razorpay_payment_id%' or sqlerrm like '%orders_channel_external_idx%' then
      return jsonb_build_object('duplicate', true);
    end if;
    raise;
end;
$$;

-- ---------------------------------------------------------------- 9. locked away from the public key

do $$
declare t text;
begin
  foreach t in array array['product_slug_redirects', 'collections', 'collection_products',
                           'coupons', 'coupon_redemptions', 'store_reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

revoke all on sequence coupon_redemptions_id_seq from anon, authenticated;
grant usage, select on sequence coupon_redemptions_id_seq to service_role;

revoke execute on function public.place_order(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.place_order(jsonb, jsonb) to service_role;

commit;

-- What was done: collections and how many pieces each holds, and any repeated SKUs.
select 'collection: ' || c.name as what, count(cp.product_id)::text as how_many
  from collections c left join collection_products cp on cp.collection_id = c.id
 group by c.name, c.sort
union all
select 'products without an address', count(*)::text from products where slug is null
union all
select 'repeated SKU: ' || upper(trim(sku)), count(*)::text
  from products where coalesce(sku, '') <> ''
 group by upper(trim(sku)) having count(*) > 1;
