import React from 'react';
import { Link } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { formatINR } from '@cartnest/shared';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { apiRequest } from '../lib/api.js';

export function ComparePage() {
  const { compareSlugs, toggleCompare, clearCompare, addToCart, pinCode } = useStorefront();

  const queries = useQueries({
    queries: compareSlugs.map((slug) => ({
      queryKey: ['product-detail', slug, pinCode],
      queryFn: () => apiRequest(`/catalog/products/${slug}?pinCode=${encodeURIComponent(pinCode)}`)
    }))
  });

  const products = queries.map((q) => q.data?.product).filter(Boolean);

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Side-by-Side Product Comparison</h1>
          {compareSlugs.length > 0 && (
            <button type="button" className="cn-btn cn-btn-secondary" onClick={clearCompare}>Clear All</button>
          )}
        </div>

        {compareSlugs.length === 0 ? (
          <p>No products selected for comparison yet. Click the scale icon on any product card to compare up to 4 products.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: 10, border: '1px solid #e2e8f0', width: 170 }}>Attribute</th>
                  {products.map((p) => (
                    <th key={p.id} style={{ padding: 10, border: '1px solid #e2e8f0', verticalAlign: 'top' }}>
                      <img src={p.defaultVariant?.imageUrl || p.mediaUrls?.[0]} alt={p.title} style={{ width: 110, height: 110, objectFit: 'contain', margin: '0 auto 8px' }} />
                      <Link to={`/product/${p.slug}`} style={{ fontSize: 13 }}>{p.title}</Link>
                      <div style={{ marginTop: 8 }}>
                        <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 11, padding: '3px 8px' }} onClick={() => toggleCompare(p.slug)}>
                          Remove
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ padding: 10, border: '1px solid #e2e8f0', fontWeight: 700 }}>Price (INR)</td>
                  {products.map((p) => (
                    <td key={p.id} style={{ padding: 10, border: '1px solid #e2e8f0', fontWeight: 700, fontSize: 16 }}>
                      {p.primaryOffer ? formatINR(p.primaryOffer.pricePaise) : 'Unavailable'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td style={{ padding: 10, border: '1px solid #e2e8f0', fontWeight: 700 }}>Rating</td>
                  {products.map((p) => (
                    <td key={p.id} style={{ padding: 10, border: '1px solid #e2e8f0' }}>★ {p.avgRating} ({p.reviewCount})</td>
                  ))}
                </tr>
                <tr>
                  <td style={{ padding: 10, border: '1px solid #e2e8f0', fontWeight: 700 }}>Seller</td>
                  {products.map((p) => (
                    <td key={p.id} style={{ padding: 10, border: '1px solid #e2e8f0' }}>{p.primaryOffer?.sellerName || '—'}</td>
                  ))}
                </tr>
                <tr>
                  <td style={{ padding: 10, border: '1px solid #e2e8f0', fontWeight: 700 }}>Warranty</td>
                  {products.map((p) => (
                    <td key={p.id} style={{ padding: 10, border: '1px solid #e2e8f0' }}>{p.warrantySummary}</td>
                  ))}
                </tr>
                <tr>
                  <td style={{ padding: 10, border: '1px solid #e2e8f0', fontWeight: 700 }}>Action</td>
                  {products.map((p) => (
                    <td key={p.id} style={{ padding: 10, border: '1px solid #e2e8f0' }}>
                      {p.primaryOffer && (
                        <button type="button" className="cn-btn cn-btn-primary" style={{ fontSize: 12 }} onClick={() => addToCart({ offerId: p.primaryOffer.id, quantity: 1 })}>
                          Add to Cart
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
