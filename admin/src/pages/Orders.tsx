import React, { useEffect, useMemo, useState } from 'react';
import { Ban, Crosshair, IndianRupee, MapPin, PackageCheck, Search, ShoppingBag, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { apiJson } from '../api';
import { ExportButton } from '../components/ExportButton';
import { itemColumns, itemRows, orderColumns } from '../exports';
import { ShippingPanel } from '../components/ShippingPanel';
import { Order } from '../types';
import { CHANNEL_BADGES, CHANNEL_LABELS, ORDER_STATUSES, STATUS_BADGES, STATUS_HELP } from '../statuses';

const STATUSES: string[] = [...ORDER_STATUSES];

/** The address as a courier would need to read it, whatever shape it is in. */
function fullAddress(value: Order['shippingAddress']): string {
  if (!value) return '—';
  if (typeof value === 'string') return value;
  const a = value as unknown as Record<string, string>;
  return (
    [a.addressLine1, a.addressLine2, a.landmark && `Near ${a.landmark}`, a.city, a.state, a.pincode, a.country]
      .filter(Boolean)
      .join(', ') || '—'
  );
}

/** Coordinates the customer chose to share, if they used the location button. */
function geoOf(
  value: Order['shippingAddress']
): { latitude: number; longitude: number; accuracy: number } | null {
  if (!value || typeof value !== 'object') return null;
  const geo = (value as any).geo;
  return geo && Number.isFinite(geo.latitude) && Number.isFinite(geo.longitude)
    ? geo
    : null;
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-[#F0ECE4] rounded ${className}`} />;
}

/** initialStatus: open already filtered, e.g. from the dashboard's to-do list. */
export const OrdersPage: React.FC<{ initialStatus?: string }> = ({ initialStatus }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus ?? 'all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  // Cancelled orders are a different job from live ones — they are chased for
  // refunds, not packed — so they get their own list rather than sitting in the
  // middle of the queue where they are scrolled past.
  const [view, setView] = useState<'active' | 'cancelled' | 'all'>(initialStatus === 'Cancelled' ? 'cancelled' : 'active');

  const refresh = () =>
    apiJson<Order[]>('/api/orders')
      .then(setOrders)
      .catch((err: any) => toast.error(err?.message || 'Could not load orders'))
      .finally(() => setLoading(false));

  useEffect(() => { refresh(); }, []);

  const cancelled = useMemo(
    () => orders.filter(o => o.orderStatus === 'Cancelled'),
    [orders]
  );
  const refundsDue = useMemo(
    () => cancelled.filter(o => o.refundStatus === 'Due'),
    [cancelled]
  );
  const refundDueTotal = useMemo(
    () => refundsDue.reduce((sum, o) => sum + (o.totalINR ?? 0), 0),
    [refundsDue]
  );

  const filtered = useMemo(() => {
    let list = orders;
    if (view === 'active') list = list.filter(o => o.orderStatus !== 'Cancelled');
    if (view === 'cancelled') list = cancelled;
    if (statusFilter !== 'all') list = list.filter(o => o.orderStatus === statusFilter);
    if (channelFilter !== 'all') list = list.filter(o => (o.channel ?? 'website') === channelFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        o =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q) ||
          o.customerEmail.toLowerCase().includes(q) ||
          (o.externalOrderId ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [orders, cancelled, search, statusFilter, channelFilter, view]);

  const updateStatus = async (orderId: string, status: string) => {
    const prev = orders;
    setOrders(os => os.map(o => (o.id === orderId ? { ...o, orderStatus: status as Order['orderStatus'] } : o)));
    try {
      await apiJson(`/api/orders/${orderId}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
      toast.success(`Order marked "${status}"`);
    } catch (err: any) {
      setOrders(prev);
      toast.error(err?.message || 'Could not update status');
    }
  };

  /** An RTO parcel is back on the shelf: its stock is counted again, once. */
  const rtoReceived = async (orderId: string) => {
    try {
      const updated = await apiJson<Order>(`/api/orders/${orderId}/rto-received`, { method: 'PUT' });
      setOrders(os => os.map(o => (o.id === orderId ? { ...o, ...updated } : o)));
      toast.success('Marked received — stock added back');
    } catch (err: any) {
      toast.error(err?.message || 'Could not mark it received');
    }
  };

  const setRefunded = async (orderId: string, refunded: boolean) => {
    const prev = orders;
    setOrders(os =>
      os.map(o => (o.id === orderId ? { ...o, refundStatus: refunded ? 'Refunded' : 'Due' } : o))
    );
    try {
      await apiJson(`/api/orders/${orderId}/refund`, {
        method: 'PUT',
        body: JSON.stringify({ refunded }),
      });
      toast.success(refunded ? 'Marked as refunded' : 'Marked as still owed');
    } catch (err: any) {
      setOrders(prev);
      toast.error(err?.message || 'Could not record the refund');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl text-gold-gradient uppercase">Orders</h1>
          <p className="text-[11px] text-[#6B7280] mt-1">
            {loading
              ? 'Loading…'
              : `${filtered.length} of ${view === 'cancelled' ? cancelled.length : orders.length} orders`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportButton
            rows={filtered}
            columns={orderColumns}
            filename={view === 'cancelled' ? 'al-kaif-cancelled-orders' : 'al-kaif-orders'}
            label="Export orders"
          />
          <ExportButton
            rows={itemRows(filtered)}
            columns={itemColumns}
            filename="al-kaif-order-items"
            label="Export pieces sold"
          />
        </div>
      </div>

      {/* Which list you are working: the live queue, or the cancelled book. */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { key: 'active', label: 'Active', count: orders.length - cancelled.length },
          { key: 'cancelled', label: 'Cancelled', count: cancelled.length },
          { key: 'all', label: 'All', count: orders.length },
        ] as const).map(tab => (
          <button
            key={tab.key}
            onClick={() => { setView(tab.key); setStatusFilter('all'); }}
            className={`px-3 py-1.5 text-[11px] uppercase tracking-wider rounded-xs border transition-colors ${
              view === tab.key
                ? 'border-[#B8860B] bg-[#B8860B]/15 text-[#B8860B]'
                : 'border-[#EAE5D9] text-[#6B7280] hover:border-[#B8860B]/50 hover:text-[#996515]'
            }`}
          >
            {tab.key === 'cancelled' && <Ban className="w-3 h-3 inline-block mr-1.5 -mt-0.5" />}
            {tab.label}
            <span className="ml-1.5 text-[10px] opacity-70">{loading ? '' : tab.count}</span>
          </button>
        ))}
      </div>

      {/* Money taken for orders that will not be delivered. It is stated in one
          line because it is the only thing in the cancelled book that is
          urgent — a client waiting on a refund is a client writing to you. */}
      {view === 'cancelled' && !loading && refundsDue.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border border-amber-500/30 bg-amber-500/5 px-4 py-3 rounded-xs">
          <IndianRupee className="w-4 h-4 text-amber-700" />
          <span className="text-xs text-[#18181B]">
            <strong className="text-amber-700">
              {refundsDue.length} refund{refundsDue.length === 1 ? '' : 's'} owed
            </strong>{' '}
            — ₹{refundDueTotal.toLocaleString('en-IN')} taken for orders that will not be delivered.
          </span>
          <span className="text-[10px] text-[#6B7280]">
            Refund in Razorpay, then mark it below.
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52">
          <Search className="w-4 h-4 text-[#B8860B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by order number, customer, phone or email..."
            className="w-full bg-[#FFFFFF] border border-[#EAE5D9] text-xs p-2.5 pl-9 rounded-xs focus:border-[#B8860B] focus:outline-none"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#18181B]">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="bg-[#FFFFFF] border border-[#EAE5D9] text-xs text-[#996515] p-2.5 rounded-xs focus:outline-none"
        >
          <option value="all">All statuses</option>
          {(view === 'cancelled' ? [] : view === 'active' ? STATUSES.filter(x => x !== 'Cancelled') : STATUSES)
            .map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={channelFilter}
          onChange={e => setChannelFilter(e.target.value)}
          className="bg-[#FFFFFF] border border-[#EAE5D9] text-xs text-[#996515] p-2.5 rounded-xs focus:outline-none"
        >
          <option value="all">All channels</option>
          {Object.entries(CHANNEL_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>

      {/* Orders list */}
      <div className="space-y-4">
        {loading && Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="p-5 bg-[#FFFFFF] border border-[#EAE5D9] rounded-xs space-y-4">
            <div className="flex justify-between"><Skeleton className="h-6 w-40" /><Skeleton className="h-8 w-44" /></div>
            <Skeleton className="h-10 w-full" />
          </div>
        ))}

        {!loading && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 border border-[#EAE5D9] rounded-xs">
            <div className="w-14 h-14 rounded-xs bg-[#FFFFFF] border border-[#EAE5D9] flex items-center justify-center">
              <ShoppingBag className="w-6 h-6 text-[#6B7280]" />
            </div>
            <p className="text-[#18181B] font-medium text-sm">
              {search || statusFilter !== 'all'
                ? 'No orders match your filters'
                : view === 'cancelled'
                ? 'No cancelled orders'
                : 'No orders yet'}
            </p>
            <p className="text-[#6B7280] text-[11px]">
              {search || statusFilter !== 'all'
                ? 'Try clearing the search or status filter.'
                : view === 'cancelled'
                ? 'Nothing has been cancelled. Long may it last.'
                : 'New orders will appear here.'}
            </p>
          </div>
        )}

        {!loading && filtered.map(o => (
          <div key={o.id} className="p-5 bg-[#FFFFFF] border border-[#EAE5D9] hover:border-[#B8860B]/40 rounded-xs space-y-4 text-xs transition-colors">
            <div className="flex flex-wrap justify-between items-start gap-3 pb-3 border-b border-[#EAE5D9]">
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-serif text-lg text-[#B8860B]">{o.orderNumber}</span>
                  {o.oversold && (
                    <span
                      className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 border border-red-300 bg-red-50 text-red-700"
                      title="A piece in this order sold with not enough stock. Check the shelf before packing."
                    >
                      Oversold
                    </span>
                  )}
                  <span
                    title={STATUS_HELP[o.orderStatus]}
                    className={`px-2 py-0.5 text-[10px] rounded-full border ${STATUS_BADGES[o.orderStatus] ?? STATUS_BADGES['Unfulfilled']}`}
                  >
                    {o.orderStatus}
                  </span>
                  {o.channel && o.channel !== 'website' && (
                    <span className={`px-2 py-0.5 text-[10px] rounded-xs border ${CHANNEL_BADGES[o.channel]}`}>
                      {CHANNEL_LABELS[o.channel]} · {o.externalOrderId}
                    </span>
                  )}
                  {o.couponCode && (
                    <span className="px-2 py-0.5 text-[10px] rounded-xs border border-emerald-500/30 bg-emerald-50 text-emerald-800">
                      Coupon {o.couponCode}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-[#6B7280] block mt-1">
                  {o.customerName} • {o.customerPhone} • {new Date(o.createdAt).toLocaleString('en-IN')}
                </span>
                <span className={`text-[10px] block mt-0.5 ${o.paymentStatus === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                  Payment: {o.paymentStatus} ({o.paymentMethod})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[#996515] uppercase">Update:</span>
                <select
                  value={o.orderStatus}
                  onChange={e => updateStatus(o.id, e.target.value)}
                  className="bg-[#FBF9F5] border border-[#B8860B] text-xs text-[#B8860B] p-1.5 rounded-xs"
                >
                  {STATUSES.map(s => <option key={s} value={s} title={STATUS_HELP[s]}>{s}</option>)}
                </select>
                {o.orderStatus === 'RTO' && (
                  o.rtoReceivedAt ? (
                    <span className="text-[10px] text-emerald-700" title={new Date(o.rtoReceivedAt).toLocaleString('en-IN')}>
                      Received back
                    </span>
                  ) : (
                    <button
                      onClick={() => rtoReceived(o.id)}
                      title="The parcel is back in the shop. Adds its pieces back to stock."
                      className="inline-flex items-center gap-1.5 border border-orange-500/40 bg-orange-50 text-orange-800 px-2.5 py-1 text-[10px] uppercase tracking-wider rounded-xs hover:border-orange-500"
                    >
                      <PackageCheck className="w-3 h-3" />
                      Mark received
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="space-y-2">
              {o.items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  {item.product.image && (
                    <img src={item.product.image} alt={item.product.name} className="w-10 h-10 object-cover rounded-xs border border-[#EAE5D9]" />
                  )}
                  <span className="flex-1 text-[#18181B]">
                    {item.product.name}
                    {item.selectedSize && (
                      <span className="ml-2 px-2 py-0.5 bg-[#B8860B]/15 border border-[#B8860B]/40 text-[#B8860B] text-[10px] uppercase tracking-wider rounded-xs">
                        Size: {item.selectedSize}
                      </span>
                    )}
                  </span>
                  <span className="text-[#6B7280]">× {item.quantity}</span>
                  <span className="font-mono text-[#B8860B]">
                    ₹{(item.product.priceINR * item.quantity).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#EAE5D9] flex flex-wrap justify-between gap-2 text-[#6B7280]">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <MapPin className="w-3 h-3 text-[#B8860B] shrink-0" />
                <span className="text-[#18181B]">{fullAddress(o.shippingAddress)}</span>
                {/* Shared by the customer at checkout, and only then. It is how
                    a courier finds a house that has never had a number. */}
                {geoOf(o.shippingAddress) && (
                  <a
                    href={`https://www.google.com/maps?q=${geoOf(o.shippingAddress)!.latitude},${geoOf(o.shippingAddress)!.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    title={`Shared by the customer, accurate to about ${geoOf(o.shippingAddress)!.accuracy}m`}
                    className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#996515] border border-[#B8860B]/40 px-1.5 py-0.5 rounded-xs hover:border-[#B8860B]"
                  >
                    <Crosshair className="w-2.5 h-2.5" />
                    Pinned location
                  </a>
                )}
              </span>
              <span className="font-mono text-[#B8860B]">
                {(o.shippingINR ?? 0) > 0 && (
                  <span className="text-[10px] text-[#6B7280] mr-2">
                    + ₹{(o.shippingINR ?? 0).toLocaleString('en-IN')} shipping
                  </span>
                )}
                {(o.codFeeINR ?? 0) > 0 && (
                  <span className="text-[10px] text-[#6B7280] mr-2">
                    + ₹{(o.codFeeINR ?? 0).toLocaleString('en-IN')} COD
                  </span>
                )}
                Total: ₹{o.totalINR.toLocaleString('en-IN')}
              </span>
            </div>

            {o.orderStatus === 'Cancelled' ? (
              /* A cancelled order is not shipped, it is settled. What matters
                 here is when, who asked, why, and whether the money went back. */
              <div className="border-t border-[#EAE5D9] pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[10px] uppercase tracking-[0.2em] text-[#6B7280] flex items-center gap-2">
                    <Ban className="w-3.5 h-3.5 text-red-700" />
                    Cancelled
                    {o.cancelledAt && (
                      <span className="normal-case tracking-normal text-[#18181B]">
                        {new Date(o.cancelledAt).toLocaleString('en-IN')}
                      </span>
                    )}
                    {o.cancelledBy && (
                      <span className="normal-case tracking-normal">
                        · by the {o.cancelledBy === 'customer' ? 'customer' : 'shop'}
                      </span>
                    )}
                  </span>

                  {o.paymentStatus === 'Paid' && (
                    o.refundStatus === 'Refunded' ? (
                      <button
                        onClick={() => setRefunded(o.id, false)}
                        title="Recorded as refunded — click if that was a mistake"
                        className="inline-flex items-center gap-1.5 border border-emerald-500/40 text-emerald-700 px-2.5 py-1 text-[10px] uppercase tracking-wider rounded-xs hover:border-emerald-400"
                      >
                        <IndianRupee className="w-3 h-3" />
                        Refunded
                      </button>
                    ) : (
                      <button
                        onClick={() => setRefunded(o.id, true)}
                        className="inline-flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/40 text-amber-700 px-2.5 py-1 text-[10px] uppercase tracking-wider rounded-xs hover:border-amber-400"
                      >
                        <IndianRupee className="w-3 h-3" />
                        Refund ₹{o.totalINR.toLocaleString('en-IN')} owed — mark sent
                      </button>
                    )
                  )}
                </div>

                {o.cancellationReason && (
                  <p className="text-[11px] text-[#18181B]">
                    <span className="text-[#6B7280]">Reason: </span>
                    {o.cancellationReason}
                  </p>
                )}

                {o.awbNumber && (
                  <p className="text-[10px] text-[#6B7280]">
                    A parcel had already gone out on AWB{' '}
                    <span className="font-mono text-[#996515]">{o.awbNumber}</span> — check the
                    courier before considering this closed.
                  </p>
                )}
              </div>
            ) : o.channel && o.channel !== 'website' ? (
              <p className="border-t border-[#EAE5D9] pt-3 text-[10px] text-[#6B7280]">
                Shipped by {CHANNEL_LABELS[o.channel]}. Update the status here as it moves so the stock stays right.
              </p>
            ) : (
              <ShippingPanel
                order={o}
                onChange={updated =>
                  setOrders(os => os.map(x => (x.id === updated.id ? { ...x, ...updated } : x)))
                }
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
