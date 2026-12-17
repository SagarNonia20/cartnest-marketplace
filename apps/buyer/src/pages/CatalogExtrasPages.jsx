import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SPECIAL_COLLECTION_HUBS, formatINR, formatISTDate } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { ProductCard } from '../components/ProductCard.jsx';
import { useStorefront } from '../context/StorefrontContext.jsx';

export function DepartmentsPage() {
  const { data } = useQuery({
    queryKey: ['all-departments'],
    queryFn: () => apiRequest('/catalog/departments')
  });

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>All 20 Departments & Curated Hubs</h1>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
          {(data?.departments || []).map((d) => (
            <Link key={d.id} to={`/department/${d.slug}`} className="cn-card" style={{ color: '#0f1111' }}>
              <strong style={{ fontSize: 15 }}>{d.name}</strong>
              <div style={{ fontSize: 12, color: '#565959', marginTop: 4 }}>{d._count?.products || 0} products · GST {(d.gstBps / 100).toFixed(0)}%</div>
            </Link>
          ))}
        </div>

        <h2 style={{ marginTop: 26, fontSize: 18 }}>Specialty Storefronts</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
          {SPECIAL_COLLECTION_HUBS.map((hub) => (
            <Link key={hub.slug} to={`/${hub.slug === 'wholesale' ? 'business' : hub.slug}`} className="cn-card" style={{ color: '#0f1111' }}>
              <span className="cn-badge-deal" style={{ background: '#007185' }}>{hub.badge}</span>
              <div style={{ fontWeight: 700, fontSize: 15, marginTop: 8 }}>{hub.title}</div>
              <p style={{ fontSize: 12.5, color: '#565959', margin: '4px 0 0' }}>{hub.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SellerStorePage() {
  const { slug } = useParams();
  const { pinCode } = useStorefront();
  const { data, isLoading } = useQuery({
    queryKey: ['seller-store', slug, pinCode],
    queryFn: () => apiRequest(`/catalog/sellers/${slug}?pinCode=${encodeURIComponent(pinCode)}`)
  });

  if (isLoading) return <div className="cn-container" style={{ padding: 32 }}>Loading seller storefront...</div>;
  if (!data?.seller) return <div className="cn-container" style={{ padding: 32 }}>Seller profile not found.</div>;

  const { seller, items } = data;
  return (
    <div className="cn-container" style={{ paddingTop: 16 }}>
      <div className="cn-card" style={{ marginBottom: 16, background: 'linear-gradient(120deg, #131921, #232f3e)', color: '#fff' }}>
        <h1 style={{ margin: '0 0 6px', fontSize: 24 }}>{seller.storeName}</h1>
        <p style={{ margin: '0 0 8px', color: '#e2e8f0' }}>{seller.brandingTagline || 'Verified CartNest Marketplace Merchant'}</p>
        <div style={{ fontSize: 13, color: '#ffd814', fontWeight: 600 }}>
          ★ {seller.ratingAvg} ({seller.ratingCount} ratings) · Fulfilment Reliability: {seller.fulfillmentScore}% · Dispatch PIN: {seller.pickupPinCode}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {(items || []).map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </div>
  );
}

export function CouponsPage() {
  const { showToast } = useStorefront();
  const { data } = useQuery({
    queryKey: ['public-coupons'],
    queryFn: () => apiRequest('/coupons/public')
  });

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>CartNest Coupons & Bank Offers Center</h1>
        <p style={{ color: '#565959' }}>Apply coupon codes during Cart Review or Checkout.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 12 }}>
          {(data?.coupons || []).map((c) => (
            <div key={c.id} style={{ border: '1px dashed #007185', borderRadius: 8, padding: 14, background: '#f0fdfa' }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#007185' }}>CODE: {c.code}</div>
              <h3 style={{ margin: '6px 0 4px', fontSize: 16 }}>{c.title}</h3>
              <p style={{ fontSize: 12.5, color: '#334155', margin: '0 0 8px' }}>{c.description}</p>
              <div style={{ fontSize: 12, color: '#565959' }}>
                Min order: {formatINR(c.minOrderPaise)} {c.endsAt ? `· Ends ${formatISTDate(c.endsAt)}` : ''}
              </div>
              <button
                type="button"
                className="cn-btn cn-btn-primary"
                style={{ marginTop: 10, fontSize: 12 }}
                onClick={() => {
                  navigator.clipboard?.writeText(c.code);
                  showToast(`Copied coupon ${c.code}!`, 'success');
                }}
              >
                Copy Code
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
