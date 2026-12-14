import React, { useEffect, useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { Shield, LayoutDashboard, Package, ShoppingBag, Mail, LogOut, Loader2, FolderTree, Archive, Users, SlidersHorizontal, Star, Layers, IndianRupee, Percent, LayoutGrid, Store, TicketPercent } from 'lucide-react';
import { apiJson, getToken, setToken, SESSION_EXPIRED_EVENT } from './api';
import { User } from './types';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { ProductsPage } from './pages/Products';
import { OrdersPage } from './pages/Orders';
import { SubscribersPage } from './pages/Subscribers';
import { CategoriesPage } from './pages/Categories';
import { CustomersPage } from './pages/Customers';
import { SettingsPage } from './pages/Settings';
import { ReviewsPage } from './pages/Reviews';
import { CombosPage } from './pages/Combos';
import { PricingPage } from './pages/Pricing';
import { OffersPage } from './pages/Offers';
import { CollectionsPage } from './pages/Collections';
import { MarketplaceOrdersPage } from './pages/MarketplaceOrders';
import { CouponsPage } from './pages/Coupons';
import { GuidePanel } from './components/GuidePanel';
import { GUIDES } from './guides';

type Tab = 'dashboard' | 'products' | 'archived' | 'categories' | 'collections' | 'marketplace' | 'coupons' | 'orders' | 'pricing' | 'offers' | 'combos' | 'customers' | 'reviews' | 'subscribers' | 'settings';

/**
 * The menu, in five groups by job: what is sold, what it costs, what was
 * ordered, who bought it, and the shop's settings. The dashboard sits above
 * them all.
 */
const NAV_GROUPS: { title: string | null; items: { id: Tab; label: string; icon: React.FC<any> }[] }[] = [
  { title: null, items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    title: 'Catalogue',
    items: [
      { id: 'products', label: 'Products', icon: Package },
      { id: 'categories', label: 'Categories', icon: FolderTree },
      { id: 'collections', label: 'Collections', icon: LayoutGrid },
      { id: 'archived', label: 'Archived', icon: Archive },
    ],
  },
  {
    title: 'Discounts',
    items: [
      { id: 'offers', label: 'Offers', icon: Percent },
      { id: 'combos', label: 'Combo Offers', icon: Layers },
      { id: 'coupons', label: 'Coupons', icon: TicketPercent },
      { id: 'pricing', label: 'Bulk Pricing', icon: IndianRupee },
    ],
  },
  {
    title: 'Orders',
    items: [
      { id: 'orders', label: 'Orders', icon: ShoppingBag },
      { id: 'marketplace', label: 'Marketplace Orders', icon: Store },
    ],
  },
  {
    title: 'Customers',
    items: [
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'reviews', label: 'Reviews', icon: Star },
      { id: 'subscribers', label: 'Newsletter', icon: Mail },
    ],
  },
  { title: 'Settings', items: [{ id: 'settings', label: 'Settings', icon: SlidersHorizontal }] },
];

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  // A link from the storefront ("Edit this product") arrives as ?edit=<id>.
  // The id is held until the product list has loaded and the form can open.
  const [editRequest, setEditRequest] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('edit')
  );
  // What the dashboard's to-do list asked the next page to show first.
  const [pageHint, setPageHint] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() =>
    new URLSearchParams(window.location.search).get('edit') ? 'products' : 'dashboard'
  );
  // "New product here" on the Collections page opens the product form in that collection.
  const [newInCollection, setNewInCollection] = useState<string | null>(null);
  const [signedOutNotice, setSignedOutNotice] = useState<string | null>(null);

  useEffect(() => {
    const boot = async () => {
      if (getToken()) {
        try {
          const { user: me } = await apiJson<{ user: User | null }>('/api/auth/me');
          if (me?.role === 'admin') setUser(me);
          else setToken(null);
        } catch {
          setToken(null);
        }
      }
      setBooting(false);
    };
    boot();
  }, []);

  const logout = () => {
    setToken(null);
    setSignedOutNotice(null);
    setUser(null);
  };

  // A session that runs out while the panel is open used to leave a form that
  // simply refused to save. Now the sign-in screen comes back and says why.
  useEffect(() => {
    const expired = () => {
      setSignedOutNotice('Your session has expired, so that last change was not saved. Please sign in again and repeat it.');
      setUser(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  }, []);

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#B8860B] animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        notice={signedOutNotice}
        onLogin={next => {
          setSignedOutNotice(null);
          setUser(next);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex">
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: { background: '#FFFFFF', color: '#18181B', border: '1px solid #B8860B', fontSize: '13px' },
          success: { iconTheme: { primary: '#B8860B', secondary: '#FFFFFF' } },
        }}
      />
      {/* Sidebar */}
      <aside className="w-56 shrink-0 bg-[#FFFFFF] border-r border-[#EAE5D9] flex flex-col">
        <div className="p-5 border-b border-[#EAE5D9]">
          <div className="flex items-center gap-2 text-[#B8860B]">
            <Shield className="w-5 h-5" />
            <span className="font-serif text-lg text-gold-gradient">AL-KAIFF</span>
          </div>
          <span className="text-[10px] uppercase tracking-[0.25em] text-[#996515]">Admin Panel</span>
        </div>

        <nav className="flex-1 p-3 space-y-3 overflow-y-auto">
          {NAV_GROUPS.map(group => (
            <div key={group.title ?? 'top'} className="space-y-0.5">
              {group.title && (
                <p className="px-4 pt-1 pb-1 text-[9px] uppercase tracking-[0.25em] text-[#996515]/70">{group.title}</p>
              )}
          {group.items.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => { setPageHint(null); setTab(item.id); }}
                className={`w-full flex items-center gap-3 px-4 py-2 rounded-xs text-xs uppercase tracking-wider transition-colors ${
                  tab === item.id
                    ? 'bg-[#B8860B] text-black font-semibold'
                    : 'text-[#6B7280] hover:text-[#18181B] hover:bg-[#F5F2EB]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-[#EAE5D9] space-y-3">
          <div className="text-xs">
            <span className="text-[#B8860B] block font-medium">{user.name}</span>
            <span className="text-[#6B7280] text-[10px]">{user.email}</span>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-red-50 hover:bg-red-100 border border-red-500/40 text-red-700 text-[11px] uppercase tracking-wider rounded-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 p-6 pt-12 md:p-10 md:pt-12 overflow-x-hidden">
        <GuidePanel key={`guide-${tab}`} guide={GUIDES[tab]} />
        {tab === 'dashboard' && <DashboardPage onNavigate={(t, hint) => { setPageHint(hint ?? null); setTab(t as Tab); }} />}
        {tab === 'products' && <ProductsPage
            key="live"
            openId={editRequest}
            newInCollection={newInCollection}
            initialFilter={pageHint as any}
            onOpened={() => {
              setEditRequest(null);
              setNewInCollection(null);
              setPageHint(null);
              window.history.replaceState(null, '', window.location.pathname);
            }}
          />}
        {tab === 'archived' && <ProductsPage key="archived" archived />}
        {tab === 'categories' && <CategoriesPage />}
        {tab === 'collections' && <CollectionsPage onNewProduct={id => { setNewInCollection(id); setTab('products'); }} />}
        {tab === 'marketplace' && <MarketplaceOrdersPage />}
        {tab === 'coupons' && <CouponsPage />}
        {tab === 'pricing' && <PricingPage />}
        {tab === 'offers' && <OffersPage />}
        {tab === 'combos' && <CombosPage />}
        {tab === 'orders' && <OrdersPage initialStatus={pageHint ?? undefined} />}
        {tab === 'customers' && <CustomersPage />}
        {tab === 'reviews' && <ReviewsPage />}
        {tab === 'subscribers' && <SubscribersPage />}
        {tab === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
};
