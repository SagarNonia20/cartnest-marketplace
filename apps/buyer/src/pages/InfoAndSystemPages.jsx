import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DEPARTMENTS, SPECIAL_COLLECTION_HUBS } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';

export function InfoPage() {
  const { slug } = useParams();
  const { data, isLoading } = useQuery({
    queryKey: ['info-page', slug],
    queryFn: () => apiRequest(`/pages/${slug}`)
  });

  if (isLoading) return <div className="cn-container" style={{ padding: 28 }}>Loading...</div>;

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card" style={{ maxWidth: 820 }}>
        <h1 style={{ marginTop: 0 }}>{data?.title || 'Information'}</h1>
        <p style={{ lineHeight: 1.7, color: '#334155' }}>{data?.body}</p>
        <Link to="/" className="cn-btn cn-btn-secondary">Back to Storefront</Link>
      </div>
    </div>
  );
}

export function SitemapPage() {
  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0 }}>CartNest Site Directory</h1>
        <p><a href="/api/v1/sitemap.xml" target="_blank" rel="noreferrer">View XML Sitemap</a></p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div>
            <h3>20 Departments</h3>
            <ul>
              {DEPARTMENTS.map((d) => <li key={d.slug}><Link to={`/department/${d.slug}`}>{d.name}</Link></li>)}
            </ul>
          </div>
          <div>
            <h3>Collections & Shopping</h3>
            <ul>
              <li><Link to="/deals">Today&apos;s Deals</Link></li>
              <li><Link to="/coupons">Coupons Center</Link></li>
              <li><Link to="/bestsellers">Bestsellers</Link></li>
              <li><Link to="/new-releases">New Releases</Link></li>
              {SPECIAL_COLLECTION_HUBS.map((h) => (
                <li key={h.slug}><Link to={`/${h.slug === 'wholesale' ? 'business' : h.slug}`}>{h.title}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Account & Portals</h3>
            <ul>
              <li><Link to="/account">Account & Wallet</Link></li>
              <li><Link to="/orders">Orders & Returns</Link></li>
              <li><Link to="/wishlists">Wish Lists</Link></li>
              <li><Link to="/membership">CartNest Plus</Link></li>
              <li><Link to="/subscriptions">Subscribe & Save</Link></li>
              <li><Link to="/services">Pay, Travel & Media Sandbox</Link></li>
              <li><Link to="/dev/inbox">Dev OTP Inbox</Link></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="cn-container" style={{ paddingTop: 36 }}>
      <div className="cn-card" style={{ textAlign: 'center', padding: 40 }}>
        <h1 style={{ marginTop: 0 }}>404 — Looking for something?</h1>
        <p style={{ color: '#565959' }}>We couldn&apos;t find that page on CartNest.</p>
        <Link to="/" className="cn-btn cn-btn-primary">Go to CartNest Home</Link>
      </div>
    </div>
  );
}
