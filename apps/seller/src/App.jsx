import React from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LayoutDashboard, Package, Warehouse, Truck, RotateCcw, Megaphone, IndianRupee, CheckSquare, LogOut, Store } from 'lucide-react';
import { SellerProvider, useSeller } from './context/SellerContext.jsx';
import { sellerApi } from './lib/api.js';
import { SellerLandingPage, SellerLoginPage, SellerRegisterPage } from './pages/LandingAndAuth.jsx';
import { OnboardingPage, DashboardPage, CataloguePage } from './pages/DashboardAndCatalogue.jsx';
import { InventoryPage, SellerOrdersPage, SellerReturnsAndSupportPage, SellerMarketingAndSettlementsPage } from './pages/OperationsAndFinance.jsx';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

function ProtectedLayout({ children }) {
  const { user, seller, authLoading, refetchAuth } = useSeller();
  const navigate = useNavigate();

  if (authLoading) return <div style={{ padding: 32 }}>Loading Seller Central...</div>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="sc-shell">
      <aside className="sc-sidebar" aria-label="Seller Central Navigation">
        <div style={{ padding: '6px 8px 14px', borderBottom: '1px solid #334155', marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, color: '#ff9900' }}>
            <Store size={20} /> CartNest Seller
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{seller?.storeName || user.fullName}</div>
        </div>
        <NavLink to="/dashboard" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><LayoutDashboard size={16} /> Dashboard</NavLink>
        <NavLink to="/onboarding" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><CheckSquare size={16} /> Onboarding & KYC</NavLink>
        <NavLink to="/catalogue" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><Package size={16} /> Catalogue & CSV</NavLink>
        <NavLink to="/inventory" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><Warehouse size={16} /> Inventory</NavLink>
        <NavLink to="/orders" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><Truck size={16} /> Orders & Fulfilment</NavLink>
        <NavLink to="/returns" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><RotateCcw size={16} /> Returns & Reviews</NavLink>
        <NavLink to="/marketing" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><Megaphone size={16} /> Ads & Promotions</NavLink>
        <NavLink to="/settlements" className={({ isActive }) => `sc-nav-link ${isActive ? 'sc-nav-link-active' : ''}`}><IndianRupee size={16} /> Settlements</NavLink>
        <button
          type="button"
          className="sc-nav-link"
          style={{ marginTop: 'auto', background: 'transparent', border: 'none', cursor: 'pointer', color: '#fca5a5', textAlign: 'left' }}
          onClick={async () => {
            await sellerApi('/auth/seller/logout', { method: 'POST' });
            await refetchAuth();
            navigate('/login');
          }}
        >
          <LogOut size={16} /> Sign Out
        </button>
      </aside>
      <main className="sc-main">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <SellerProvider>
          <Routes>
            <Route path="/" element={<SellerLandingPage />} />
            <Route path="/login" element={<SellerLoginPage />} />
            <Route path="/register" element={<SellerRegisterPage />} />
            <Route path="/onboarding" element={<ProtectedLayout><OnboardingPage /></ProtectedLayout>} />
            <Route path="/dashboard" element={<ProtectedLayout><DashboardPage /></ProtectedLayout>} />
            <Route path="/catalogue" element={<ProtectedLayout><CataloguePage /></ProtectedLayout>} />
            <Route path="/inventory" element={<ProtectedLayout><InventoryPage /></ProtectedLayout>} />
            <Route path="/orders" element={<ProtectedLayout><SellerOrdersPage /></ProtectedLayout>} />
            <Route path="/returns" element={<ProtectedLayout><SellerReturnsAndSupportPage /></ProtectedLayout>} />
            <Route path="/marketing" element={<ProtectedLayout><SellerMarketingAndSettlementsPage mode="marketing" /></ProtectedLayout>} />
            <Route path="/settlements" element={<ProtectedLayout><SellerMarketingAndSettlementsPage mode="settlements" /></ProtectedLayout>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SellerProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
