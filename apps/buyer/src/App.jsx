import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StorefrontProvider } from './context/StorefrontContext.jsx';
import { Header } from './components/Header.jsx';
import { Footer } from './components/Footer.jsx';
import { AssistantDrawer } from './components/AssistantDrawer.jsx';
import { CompareFloatingBar } from './components/CompareFloatingBar.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { SearchPage } from './pages/SearchPage.jsx';
import { ProductPage } from './pages/ProductPage.jsx';

const CartPage = lazy(() => import('./pages/CartPage.jsx').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.jsx').then((m) => ({ default: m.CheckoutPage })));
const OrdersPage = lazy(() => import('./pages/OrdersPage.jsx').then((m) => ({ default: m.OrdersPage })));
const BuyerLoginPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.BuyerLoginPage })));
const BuyerRegisterPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.BuyerRegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.ForgotPasswordPage })));
const DevInboxPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.DevInboxPage })));
const ComparePage = lazy(() => import('./pages/ComparePage.jsx').then((m) => ({ default: m.ComparePage })));
const DepartmentsPage = lazy(() => import('./pages/CatalogExtrasPages.jsx').then((m) => ({ default: m.DepartmentsPage })));
const SellerStorePage = lazy(() => import('./pages/CatalogExtrasPages.jsx').then((m) => ({ default: m.SellerStorePage })));
const CouponsPage = lazy(() => import('./pages/CatalogExtrasPages.jsx').then((m) => ({ default: m.CouponsPage })));
const AccountPage = lazy(() => import('./pages/AccountAndListsPages.jsx').then((m) => ({ default: m.AccountPage })));
const WishlistsPage = lazy(() => import('./pages/AccountAndListsPages.jsx').then((m) => ({ default: m.WishlistsPage })));
const SupportPage = lazy(() => import('./pages/AccountAndListsPages.jsx').then((m) => ({ default: m.SupportPage })));
const MembershipPage = lazy(() => import('./pages/MembershipAndServicesPages.jsx').then((m) => ({ default: m.MembershipPage })));
const SubscriptionsPage = lazy(() => import('./pages/MembershipAndServicesPages.jsx').then((m) => ({ default: m.SubscriptionsPage })));
const GiftCardsPage = lazy(() => import('./pages/MembershipAndServicesPages.jsx').then((m) => ({ default: m.GiftCardsPage })));
const BusinessPage = lazy(() => import('./pages/MembershipAndServicesPages.jsx').then((m) => ({ default: m.BusinessPage })));
const GroceryPage = lazy(() => import('./pages/MembershipAndServicesPages.jsx').then((m) => ({ default: m.GroceryPage })));
const ServicesPage = lazy(() => import('./pages/MembershipAndServicesPages.jsx').then((m) => ({ default: m.ServicesPage })));
const InfoPage = lazy(() => import('./pages/InfoAndSystemPages.jsx').then((m) => ({ default: m.InfoPage })));
const SitemapPage = lazy(() => import('./pages/InfoAndSystemPages.jsx').then((m) => ({ default: m.SitemapPage })));
const NotFoundPage = lazy(() => import('./pages/InfoAndSystemPages.jsx').then((m) => ({ default: m.NotFoundPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false }
  }
});

export function BuyerAppShell() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', maxWidth: '100%', overflowX: 'clip' }}>
      <Header />
      <main className="cn-page-shell" style={{ flex: 1 }}>
        <Suspense fallback={<div className="cn-container" style={{ padding: 24 }}>Loading page...</div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/department/:slug" element={<SearchPage />} />
            <Route path="/brands/:slug" element={<SearchPage />} />
            <Route path="/deals" element={<SearchPage fixedSort="discount" pageTitle="Today's Lightning Deals" />} />
            <Route path="/bestsellers" element={<SearchPage fixedSort="featured" pageTitle="CartNest Bestsellers" />} />
            <Route path="/new-releases" element={<SearchPage fixedSort="newest" pageTitle="Hot New Releases" />} />
            <Route path="/custom-products" element={<SearchPage fixedCollection="custom-products" pageTitle="Custom & Made-to-Order" />} />
            <Route path="/clearance" element={<SearchPage fixedCollection="clearance" pageTitle="Clearance & Open-Box Store" />} />
            <Route path="/local-makers" element={<SearchPage fixedCollection="local-makers" pageTitle="CartNest Karigar · Local Makers" />} />
            <Route path="/new-brands" element={<SearchPage fixedCollection="new-brands" pageTitle="Launchpad · Emerging Indian Brands" />} />
            <Route path="/departments" element={<DepartmentsPage />} />
            <Route path="/coupons" element={<CouponsPage />} />
            <Route path="/product/:slug" element={<ProductPage />} />
            <Route path="/seller/:slug" element={<SellerStorePage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrdersPage />} />
            <Route path="/login" element={<BuyerLoginPage />} />
            <Route path="/register" element={<BuyerRegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/dev/inbox" element={<DevInboxPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/wishlists" element={<WishlistsPage />} />
            <Route path="/wishlists/shared/:shareSlug" element={<WishlistsPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/membership" element={<MembershipPage />} />
            <Route path="/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/gift-cards" element={<GiftCardsPage />} />
            <Route path="/business" element={<BusinessPage />} />
            <Route path="/grocery" element={<GroceryPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/services/:type" element={<ServicesPage />} />
            <Route path="/assistant" element={<HomePage />} />
            <Route path="/info/:slug" element={<InfoPage />} />
            <Route path="/sitemap" element={<SitemapPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <CompareFloatingBar />
      <AssistantDrawer />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <StorefrontProvider>
          <BuyerAppShell />
        </StorefrontProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
