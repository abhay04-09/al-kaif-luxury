-- 026: the new order statuses. Run on go-live day, right after the new Worker
-- is deployed (the new Worker understands both the old and the new names, so
-- the order of the two does not break anything — but the old Worker does not
-- understand the new names, so do not run this while it is still live).
--
--   Placed, Accepted, In Process      -> Unfulfilled
--   (new) packed, label ready         -> Fulfilled
--   Shipped, courier not yet scanned  -> Pickup Pending
--   Shipped and scanned, Out for Delivery -> In Transit
--   Delivered                         -> Delivered
--   Cancelled                         -> Cancelled
--   (new) returning to the shop       -> RTO
--
-- Safe to run twice.

begin;

update orders set order_status = 'Unfulfilled'
 where order_status in ('Placed', 'Accepted', 'In Process');

update orders set order_status = 'In Transit'
 where order_status = 'Out for Delivery'
    or (order_status = 'Shipped' and coalesce(tracking_status, '') ~* '(picked|transit|dispatch|reached|out for delivery|in-transit|shipped)');

update orders set order_status = 'Pickup Pending'
 where order_status = 'Shipped';

alter table orders alter column order_status set default 'Unfulfilled';

commit;

select order_status, count(*) from orders group by order_status order by 2 desc;
