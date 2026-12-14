import React, { useEffect, useState } from 'react';
import {
  DollarSign, ShoppingBag, Package, Mail, Plus, ArrowRight, FolderTree, Star,
  PackageOpen, Truck, Undo2, IndianRupee, MessageSquare, AlertTriangle, ImageOff, Tag, CheckCircle2,
} from 'lucide-react';
import { apiJson } from '../api';
import { Order, Product } from '../types';
import { STATUS_BADGES } from '../statuses';

const ORDER_BADGES: Record<string, string> = {
  ...STATUS_BADGES,
  'Cancelled': 'bg-red-500/10 text-red-700 border-red-500/20',
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-[#F0ECE4] rounded ${className}`} />;
}

function StatCard({
  label, value, icon: Icon, sub, loading,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  sub?: string;
  loading: boolean;
}) {
  return (
    <div className="p-6 bg-[#FFFFFF] border border-[#EAE5D9] hover:border-[#B8860B]/60 rounded-xs transition-colors group">
      <div className="flex items-start justify-between mb-3">
        <span className="text-[10px] text-[#6B7280] uppercase tracking-widest">{label}</span>
        <div className="p-2 bg-[#F5F2EB] rounded-xs group-hover:bg-[#D19A1C]/10 transition-colors">
          <Icon className="w-4 h-4 text-[#B8860B]" />
        </div>
      </div>
      {loading ? (
        <Skeleton className="h-8 w-28" />
      ) : (
        <span className="font-serif text-2xl text-[#B8860B] block">{value}</span>
      )}
      {sub && !loading && <p className="text-[10px] text-[#6B7280] mt-1">{sub}</p>}
    </div>
  );
}

/** One line of the to-do list: how many, what it means, where it opens. */
type Todo = { count: number; label: string; hint: string; icon: React.FC<any>; tone: string; go: () => void };

export const DashboardPage: React.FC<{ onNavigate?: (tab: string, hint?: string) => void }> = ({ onNavigate }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      apiJson<Order[]>('/api/orders').then(setOrders),
      apiJson<Product[]>('/api/admin/products').then(setProducts),
      apiJson<any[]>('/api/newsletter').then(s => setSubscriberCount(s.length)),
      apiJson<any[]>('/api/admin/store-reviews?status=pending').then(r => setPendingReviews(r.length)),
    ]).finally(() => setLoading(false));
  }, []);

  const paidRevenue = orders
    .filter(o => o.paymentStatus === 'Paid')
    .reduce((acc, o) => acc + o.totalINR, 0);
  const pendingOrders = orders.filter(o => o.orderStatus === 'Unfulfilled').length;
  const featuredCount = products.filter(p => p.featured).length;
  const outOfStock = products.filter(p => !p.inStock).length;

  // What needs doing, in the order a day goes: pack, ship, chase, tidy.
  const count = (status: string) => orders.filter(o => o.orderStatus === status).length;
  const lowStock = products.filter(
    p => p.stockQuantity !== null && p.stockQuantity !== undefined && p.stockQuantity > 0 &&
      p.stockQuantity <= (p.lowStockThreshold ?? 3)
  ).length;
  const todos: Todo[] = [
    { count: count('Unfulfilled'), label: 'Orders to pack', hint: 'New orders. Pack them, then mark Fulfilled.', icon: PackageOpen, tone: 'text-amber-700', go: () => onNavigate?.('orders', 'Unfulfilled') },
    { count: count('Fulfilled'), label: 'Packed, book the courier', hint: 'Press Ship with Shipmozo on each.', icon: Tag, tone: 'text-purple-700', go: () => onNavigate?.('orders', 'Fulfilled') },
    { count: count('Pickup Pending'), label: 'Waiting for pickup', hint: 'The courier has not collected these yet.', icon: Truck, tone: 'text-cyan-700', go: () => onNavigate?.('orders', 'Pickup Pending') },
    { count: orders.filter(o => o.orderStatus === 'RTO' && !o.rtoReceivedAt).length, label: 'Returns (RTO) on the way', hint: 'Press Mark received when the parcel is back.', icon: Undo2, tone: 'text-orange-700', go: () => onNavigate?.('orders', 'RTO') },
    { count: orders.filter(o => o.orderStatus === 'Cancelled' && o.refundStatus === 'Due').length, label: 'Refunds owed', hint: 'Send the money, then mark it sent.', icon: IndianRupee, tone: 'text-red-700', go: () => onNavigate?.('orders', 'Cancelled') },
    { count: pendingReviews, label: 'Reviews to approve', hint: 'Not on the website until you approve.', icon: MessageSquare, tone: 'text-[#996515]', go: () => onNavigate?.('reviews') },
    { count: lowStock, label: 'Products running low', hint: 'Restock before they sell out.', icon: AlertTriangle, tone: 'text-amber-700', go: () => onNavigate?.('products', 'low') },
    { count: outOfStock, label: 'Products out of stock', hint: 'Shown as sold out on the website.', icon: Package, tone: 'text-red-700', go: () => onNavigate?.('products', 'out') },
    { count: products.filter(p => !p.image).length, label: 'Products without a photo', hint: 'Hidden from the website until a photo is added.', icon: ImageOff, tone: 'text-[#6B7280]', go: () => onNavigate?.('products', 'nophoto') },
  ];
  const open = todos.filter(t => t.count > 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl text-gold-gradient uppercase">Dashboard</h1>
          <p className="text-[11px] text-[#6B7280] mt-1">Welcome back — here's how the Maison is doing.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigate?.('products', 'new')}
            className="px-4 py-2.5 bg-[#B8860B] text-black text-xs font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
          <button
            onClick={() => onNavigate?.('categories')}
            className="px-4 py-2.5 border border-[#B8860B]/60 text-[#996515] text-xs uppercase tracking-wider rounded-xs hover:border-[#B8860B] hover:text-[#B8860B] flex items-center gap-2"
          >
            <FolderTree className="w-4 h-4" />
            <span>Categories</span>
          </button>
        </div>
      </div>

      {/* Today's work: everything that is waiting on someone in the shop. */}
      <section className="border border-[#EAE5D9] rounded-xs bg-white">
        <h2 className="px-5 pt-4 pb-2 text-xs uppercase tracking-widest text-[#996515]">To do today</h2>
        {loading ? (
          <div className="px-5 pb-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14" />)}
          </div>
        ) : open.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Nothing waiting. All caught up.
          </p>
        ) : (
          <div className="px-5 pb-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {open.map(t => {
              const Icon = t.icon;
              return (
                <button
                  key={t.label}
                  onClick={t.go}
                  className="text-left p-3 border border-[#EAE5D9] rounded-xs hover:border-[#B8860B] hover:bg-[#FBF9F5] transition-colors duration-150 flex items-start gap-3"
                >
                  <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${t.tone}`} />
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                      <span className={`font-serif text-2xl ${t.tone}`}>{t.count}</span>
                      <span className="text-xs font-medium text-[#18181B]">{t.label}</span>
                    </span>
                    <span className="block text-[10px] text-[#6B7280]">{t.hint}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 ml-auto mt-1 text-[#B8860B] shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Paid Revenue"
          value={`₹${paidRevenue.toLocaleString('en-IN')}`}
          icon={DollarSign}
          sub={`${orders.filter(o => o.paymentStatus === 'Paid').length} paid orders`}
          loading={loading}
        />
        <StatCard
          label="Orders"
          value={String(orders.length)}
          icon={ShoppingBag}
          sub={pendingOrders > 0 ? `${pendingOrders} awaiting action` : 'All handled'}
          loading={loading}
        />
        <StatCard
          label="Products"
          value={String(products.length)}
          icon={Package}
          sub={outOfStock > 0 ? `${outOfStock} out of stock` : `${featuredCount} featured`}
          loading={loading}
        />
        <StatCard
          label="Subscribers"
          value={String(subscriberCount)}
          icon={Mail}
          sub="Newsletter circle"
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent orders */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs uppercase tracking-widest text-[#996515]">Latest Orders</h2>
            <button
              onClick={() => onNavigate?.('orders')}
              className="text-[10px] text-[#6B7280] hover:text-[#B8860B] uppercase tracking-wider flex items-center gap-1"
            >
              View all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="border border-[#EAE5D9] rounded-xs divide-y divide-[#EAE5D9] bg-[#FBF9F5]">
            {loading && Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-4 flex justify-between items-center">
                <div className="space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-44" /></div>
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
            {!loading && orders.slice(0, 6).map(o => (
              <div key={o.id} className="p-4 flex items-center justify-between text-xs gap-3">
                <div className="min-w-0">
                  <span className="font-mono text-[#B8860B] block">{o.orderNumber}</span>
                  <span className="text-[#6B7280] text-[10px] truncate block">
                    {o.customerName} • {timeAgo(o.createdAt)}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className={`px-2 py-0.5 text-[10px] rounded-full border ${ORDER_BADGES[o.orderStatus] ?? ORDER_BADGES['Unfulfilled']}`}>
                    {o.orderStatus}
                  </span>
                  <span className="font-mono text-[#18181B]">₹{o.totalINR.toLocaleString('en-IN')}</span>
                </div>
              </div>
            ))}
            {!loading && orders.length === 0 && (
              <div className="p-10 text-center text-xs text-[#6B7280]">No orders yet — they'll appear here.</div>
            )}
          </div>
        </div>

        {/* Featured products */}
        <div className="space-y-3">
          <h2 className="text-xs uppercase tracking-widest text-[#996515]">Featured Pieces</h2>
          <div className="border border-[#EAE5D9] rounded-xs divide-y divide-[#EAE5D9] bg-[#FBF9F5]">
            {loading && Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-3 flex items-center gap-3">
                <Skeleton className="w-10 h-10 shrink-0" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))}
            {!loading && products.filter(p => p.featured).slice(0, 5).map(p => (
              <div key={p.id} className="p-3 flex items-center gap-3 text-xs">
                <img src={p.image} alt={p.name} className="w-10 h-10 object-cover rounded-xs border border-[#EAE5D9]" />
                <div className="min-w-0 flex-1">
                  <span className="text-[#18181B] truncate block">{p.name}</span>
                  <span className="font-mono text-[10px] text-[#B8860B]">₹{p.priceINR.toLocaleString('en-IN')}</span>
                </div>
                <Star className="w-3.5 h-3.5 text-[#B8860B] fill-[#B8860B] shrink-0" />
              </div>
            ))}
            {!loading && products.filter(p => p.featured).length === 0 && (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No featured products — star some in the Products tab.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
