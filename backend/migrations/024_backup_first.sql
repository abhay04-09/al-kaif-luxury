-- Run this BEFORE 024_hardening.sql.
--
-- The Supabase free plan has no automatic backups, so this copies every table
-- that migration 024 touches into a private schema, backup_20261213, inside
-- the same database. If anything in 024 goes wrong, the data can be copied
-- back from here. (It does not protect against losing the whole project — for
-- that, the Pro plan's daily backups are the answer.)
--
-- Safe to run more than once: a copy that already exists is left alone.
-- The schema is not exposed to the website's public key.

create schema if not exists backup_20261213;
revoke all on schema backup_20261213 from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'users', 'products', 'orders', 'order_items', 'pending_checkouts',
    'settings', 'categories', 'combos', 'reviews', 'newsletter_subscribers'
  ] loop
    if to_regclass('public.' || t) is not null
       and to_regclass('backup_20261213.' || t) is null then
      execute format('create table backup_20261213.%I as table public.%I', t, t);
    end if;
  end loop;
end $$;

-- Check: every row count in the copy should equal the live table.
select 'users' as tbl, (select count(*) from public.users) as live, (select count(*) from backup_20261213.users) as copy
union all select 'products', (select count(*) from public.products), (select count(*) from backup_20261213.products)
union all select 'orders', (select count(*) from public.orders), (select count(*) from backup_20261213.orders)
union all select 'order_items', (select count(*) from public.order_items), (select count(*) from backup_20261213.order_items)
union all select 'settings', (select count(*) from public.settings), (select count(*) from backup_20261213.settings);
