/**
 * Runs schema.sql and every migration against a real (in-memory) Postgres,
 * then checks what migration 024 promises. Catches a broken migration before
 * it is pasted into the Supabase SQL editor.
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '..');
const db = new PGlite();
const rows = async (sql: string) => (await db.query<any>(sql)).rows;

beforeAll(async () => {
  // Roles and default grants shaped like Supabase's: anon can touch new tables.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;`);
  await db.exec(fs.readFileSync(path.join(root, 'schema.sql'), 'utf8'));
  const files = fs.readdirSync(path.join(root, 'migrations')).sort();
  for (const f of files.filter(f => f < '024')) {
    if (f.startsWith('023')) {
      await db.exec(`insert into categories (id, name, parent_id, sort) values ('jewellery','J',null,1) on conflict do nothing`);
    }
    await db.exec(fs.readFileSync(path.join(root, 'migrations', f), 'utf8'));
  }
  await db.exec(`
    alter table users alter column password_hash drop not null;
    insert into users (id, name, email, phone, password_hash, role) values
      ('00000000-0000-0000-0000-000000000002', 'Pw', 'pw@x', '+919999999999', 'h', 'customer'),
      ('00000000-0000-0000-0000-000000000003', 'Google', 'g@x', null, null, 'customer');
    insert into products (id, name, category, price_inr, price_usd, image, stock_quantity, in_stock) values
      ('p1', 'Ring', 'jewellery', 499, 6, 'a', 2, true);
    insert into settings (key, value) values ('shipping', '{"freeAboveINR":0}')
      on conflict (key) do update set value = excluded.value;`);
  const m24 = fs.readFileSync(path.join(root, 'migrations', '024_hardening.sql'), 'utf8');
  await db.exec(m24);
  await db.exec(m24); // safe to run twice
}, 60_000);

const placeOrder = (payment: string | null) => `select place_order(
  '{"customer_name":"A","customer_phone":"9","shipping_address":{},"subtotal_inr":970,"tax_inr":28,
    "total_inr":998,"total_usd":12,"payment_method":"Razorpay","payment_status":"Paid",
    "razorpay_payment_id":${payment === null ? 'null' : `"${payment}"`}}'::jsonb,
  '[{"product_id":"p1","product_name":"Ring","quantity":2,"price_inr":499}]'::jsonb) r`;

describe('migration 024', () => {
  it('locks tables and functions away from the public key', async () => {
    for (const sql of ['select * from pending_checkouts', 'select * from settings', "select rate_hit('x', 1, 60)"]) {
      await expect(db.exec(`set role anon; ${sql}`)).rejects.toThrow(/permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role; select count(*) from pending_checkouts; reset role;');
  });

  it('writes order, lines and stock together, and spots a repeat payment', async () => {
    const [{ r }] = await rows(placeOrder('pay_1'));
    expect(r.oversold).toBe(false);
    expect(await rows(`select stock_quantity from products where id = 'p1'`)).toEqual([{ stock_quantity: 0 }]);
    expect(await rows(`select count(*)::int n from order_items where order_id = '${r.id}'`)).toEqual([{ n: 1 }]);
    expect((await rows(placeOrder('pay_1')))[0].r).toEqual({ duplicate: true });

    const [{ r: short }] = await rows(placeOrder(null));
    expect(short.oversold).toBe(true);
    expect(await rows(`select oversold from orders where id = '${short.id}'`)).toEqual([{ oversold: true }]);

    // Cancelling twice gives the stock back once; reopening takes it again.
    expect((await rows(`select return_order_stock('${r.id}') r`))[0].r).toBe(true);
    expect((await rows(`select return_order_stock('${r.id}') r`))[0].r).toBe(false);
    expect(await rows(`select stock_quantity from products where id = 'p1'`)).toEqual([{ stock_quantity: 2 }]);
    await rows(`select retake_order_stock('${r.id}')`);
    expect(await rows(`select stock_quantity from products where id = 'p1'`)).toEqual([{ stock_quantity: 0 }]);
  });

  it('trusts numbers on file, not unproved email passwords, and sets free delivery at 499', async () => {
    expect(await rows(`select name, phone_verified_at is not null pv, email_verified_at is not null ev from users order by name`))
      .toEqual([
        { name: 'Google', pv: false, ev: true },
        { name: 'Pw', pv: true, ev: false },
      ]);
    expect(await rows(`select value->>'freeAboveINR' f from settings where key = 'shipping'`)).toEqual([{ f: '499' }]);
  });
});
