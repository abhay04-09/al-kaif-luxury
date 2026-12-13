-- 024: Security and data-safety hardening (December 2026 backend review).
--
-- Run once in the Supabase SQL editor, BEFORE deploying the Worker that goes
-- with it. Safe to run again: every statement checks before it changes.
-- Take a backup first (Database -> Backups) — this one touches live tables.
--
-- What it does:
--   1. Locks every table and function away from the public (anon) key.
--   2. Adds the columns the new sign-in, token and COD rules need.
--   3. Writes an order, its lines and its stock in one transaction.
--   4. Makes cancelling and reopening move stock exactly once.
--   5. Parks the priced basket with a card checkout, so a price change
--      mid-payment can no longer strand a paying client.
--   6. Free delivery above Rs 499, as the December 2026 delivery policy says.

begin;

-- ---------------------------------------------------------------- 1. lock-down
--
-- The Worker talks to the database with the service-role key, which ignores
-- row level security. The browser holds the public anon key (it needs it for
-- Google and mobile sign-in), and Supabase grants that key read and write on
-- every new table by default. Three tables never had RLS switched on —
-- pending_checkouts holds names, phones and addresses; settings holds the
-- shipping prices and offers — so anyone could read or change them with the
-- key from the website's own code. RLS with no policies means "nobody but the
-- service role", which is exactly what this API needs.

alter table if exists pending_checkouts enable row level security;
alter table if exists settings          enable row level security;
alter table if exists rate_limits       enable row level security;
alter table if exists users             enable row level security;
alter table if exists products          enable row level security;
alter table if exists orders            enable row level security;
alter table if exists order_items       enable row level security;
alter table if exists categories        enable row level security;
alter table if exists combos            enable row level security;
alter table if exists reviews           enable row level security;
alter table if exists newsletter_subscribers enable row level security;

-- Belt and braces: take the grants away too, so a policy added by mistake
-- later still cannot open a table to the public key.
do $$
declare t text;
begin
  foreach t in array array[
    'pending_checkouts','settings','rate_limits','users','products','orders',
    'order_items','categories','combos','reviews','newsletter_subscribers'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke all on table public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;

revoke all on sequence order_number_seq from anon, authenticated;

-- ---------------------------------------------------------------- 2. columns

-- Phone- and Google-only accounts have no password.
alter table users alter column password_hash drop not null;

-- When a number or address was proved to belong to this account (OTP / Google).
-- A number typed into a form is not proof, and must never decide whose account
-- an OTP sign-in lands in.
alter table users add column if not exists phone_verified_at timestamptz;
alter table users add column if not exists email_verified_at timestamptz;
-- Raised to sign an account out everywhere: every token carries the version it
-- was issued under, and an older one is refused.
alter table users add column if not exists token_version integer not null default 0;
-- Set for a number that keeps refusing cash-on-delivery parcels.
alter table users add column if not exists cod_disabled boolean not null default false;

-- Numbers already on file are trusted as they stand: many were confirmed by an
-- OTP sign-in that matched them, and nothing records which. Treating them all
-- as unproved would send real customers into an empty new account at their
-- next OTP sign-in. From now on, a number typed into a form starts unproved.
update users set phone_verified_at = created_at
 where phone_verified_at is null and phone is not null;
-- Accounts created by Google have an email and no password: Google verified it.
-- Administrators are trusted as they stand.
update users set email_verified_at = created_at
 where email_verified_at is null and email is not null
   and (password_hash is null or role = 'admin');

-- Stock taken by an order has been given back (cancelled). Lets cancel and
-- reopen move stock exactly once, however often the status is changed.
alter table orders add column if not exists stock_returned boolean not null default false;
-- At least one piece was sold with not enough on the shelf; the shop must act.
alter table orders add column if not exists oversold boolean not null default false;

-- Orders already cancelled by the old code had their stock put back then.
update orders set stock_returned = true
 where order_status = 'Cancelled' and stock_returned = false;

-- The basket as it was priced when the payment window opened.
alter table pending_checkouts add column if not exists priced jsonb;
alter table pending_checkouts add column if not exists total_inr numeric(12,2);

create index if not exists orders_created_at_idx on orders (created_at desc);
create index if not exists orders_user_open_cod_idx
  on orders (user_id, created_at desc)
  where payment_method = 'COD';

-- ---------------------------------------------------------------- 3. place_order
--
-- Before this, an order was written in three separate calls — the order, then
-- its lines, then the stock — so a failure in the middle left an order with no
-- lines, or lines with the stock never taken. Now it is one transaction: all of
-- it is written, or none of it.
--
-- p_order: the orders row as JSON (snake_case keys, no id/number needed).
-- p_items: an array of order_items rows as JSON.
-- Returns {"id","order_number","oversold"} or {"duplicate": true} when this
-- Razorpay payment is already an order.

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
begin
  insert into orders (
    id, order_number, user_id, customer_name, customer_email, customer_phone,
    shipping_address, subtotal_inr, tax_inr, discount_inr, shipping_inr,
    cod_fee_inr, total_inr, total_usd, payment_method, payment_status,
    order_status, razorpay_order_id, razorpay_payment_id, gift_wrapped, notes
  ) values (
    v_id, v_number, nullif(p_order->>'user_id', '')::uuid,
    p_order->>'customer_name', coalesce(p_order->>'customer_email', ''),
    p_order->>'customer_phone', p_order->'shipping_address',
    (p_order->>'subtotal_inr')::numeric, (p_order->>'tax_inr')::numeric,
    coalesce((p_order->>'discount_inr')::numeric, 0),
    coalesce((p_order->>'shipping_inr')::numeric, 0),
    coalesce((p_order->>'cod_fee_inr')::numeric, 0),
    (p_order->>'total_inr')::numeric, coalesce((p_order->>'total_usd')::numeric, 0),
    p_order->>'payment_method', p_order->>'payment_status', 'Placed',
    p_order->>'razorpay_order_id', p_order->>'razorpay_payment_id',
    coalesce((p_order->>'gift_wrapped')::boolean, false), p_order->>'notes'
  );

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
    if sqlerrm like '%razorpay_payment_id%' then
      return jsonb_build_object('duplicate', true);
    end if;
    raise;
end;
$$;

-- ---------------------------------------------------------------- 4. stock on cancel / reopen

-- Puts an order's pieces back on the shelf — once. Returns false if it had
-- already been done, so saving a cancelled order twice cannot conjure stock.
create or replace function return_order_stock(p_order_id text)
returns boolean
language plpgsql
as $$
declare v_item record;
begin
  update orders set stock_returned = true
   where id = p_order_id and stock_returned = false;
  if not found then
    return false;
  end if;
  for v_item in select product_id, quantity from order_items where order_id = p_order_id loop
    perform increment_stock(v_item.product_id, v_item.quantity);
  end loop;
  return true;
end;
$$;

-- Takes the pieces again when a cancelled order is reopened. Before, reopening
-- left the stock where it was, and cancelling again added it a second time.
create or replace function retake_order_stock(p_order_id text)
returns boolean
language plpgsql
as $$
declare
  v_item record;
  v_short boolean := false;
begin
  update orders set stock_returned = false
   where id = p_order_id and stock_returned = true;
  if not found then
    return false;
  end if;
  for v_item in select product_id, quantity from order_items where order_id = p_order_id loop
    if decrement_stock(v_item.product_id, v_item.quantity) is false then
      v_short := true;
    end if;
  end loop;
  if v_short then
    update orders set oversold = true where id = p_order_id;
  end if;
  return true;
end;
$$;

-- ---------------------------------------------------------------- functions: service role only
--
-- Postgres lets everyone run a new function by default, and Supabase exposes
-- functions over the public API — so rate_hit and next_order_number could be
-- called by anyone holding the website's anon key.

do $$
declare f text;
begin
  foreach f in array array[
    'decrement_stock(text, integer)',
    'increment_stock(text, integer)',
    'next_order_number()',
    'rate_hit(text, integer, integer)',
    'place_order(jsonb, jsonb)',
    'return_order_stock(text)',
    'retake_order_stock(text)'
  ] loop
    if to_regprocedure('public.' || f) is not null then
      execute format('revoke execute on function public.%s from public, anon, authenticated', f);
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- 6. free delivery above Rs 499

update settings
   set value = jsonb_set(value, '{freeAboveINR}', '499'::jsonb), updated_at = now()
 where key = 'shipping'
   and coalesce((value->>'freeAboveINR')::numeric, 0) = 0;

commit;
