import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { DEPARTMENTS, formatINR, maskGSTIN, maskPAN } from '@cartnest/shared';
import { sellerApi } from '../lib/api.js';
import { useSeller } from '../context/SellerContext.jsx';

export function OnboardingPage() {
  const { seller, refetchAuth, showToast } = useSeller();
  const [resubmitForm, setResubmitForm] = useState({
    storeName: seller?.storeName || '',
    legalName: seller?.legalName || '',
    ownerName: seller?.ownerName || '',
    supportEmail: seller?.supportEmail || '',
    supportPhone: seller?.supportPhone || '',
    gstin: seller?.gstin || '',
    pan: seller?.pan || '',
    pickupPinCode: seller?.pickupPinCode || '',
    pickupAddress: seller?.pickupAddress || '',
    returnAddress: seller?.returnAddress || '',
    bankAccountName: seller?.bankAccountName || '',
    bankAccountNumber: '918273645001',
    ifscCode: seller?.ifscCode || 'HDFC0000142'
  });

  if (!seller) return null;

  async function handleResubmit(e) {
    e.preventDefault();
    try {
      await sellerApi('/seller/kyc/resubmit', { method: 'POST', body: resubmitForm });
      await refetchAuth();
      showToast('KYC details resubmitted for admin review');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="sc-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Seller Onboarding & KYC Status</h1>
        <div style={{ padding: 12, borderRadius: 8, background: seller.status === 'APPROVED' ? '#ecfdf5' : seller.status === 'REJECTED' ? '#fef2f2' : '#fffbeb', border: '1px solid #cbd5e1' }}>
          <strong>Store Verification Status: {seller.status}</strong>
          {seller.rejectionReason && (
            <div style={{ color: '#b91c1c', marginTop: 6 }}>
              <strong>Rejection Reason:</strong> {seller.rejectionReason}
            </div>
          )}
        </div>
        <div style={{ marginTop: 12, fontSize: 13 }}>
          Store: <strong>{seller.storeName}</strong> · GSTIN: <code>{maskGSTIN(seller.gstin)}</code> · PAN: <code>{maskPAN(seller.pan)}</code> · Bank: <code>{seller.bankAccountNumber}</code> ({seller.ifscCode})
        </div>
      </div>

      {seller.status === 'REJECTED' && (
        <form onSubmit={handleResubmit} className="sc-card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <h2 style={{ gridColumn: 'span 2', margin: 0, fontSize: 17 }}>Update & Resubmit KYC Details</h2>
          <input required value={resubmitForm.storeName} onChange={(e) => setResubmitForm({ ...resubmitForm, storeName: e.target.value })} placeholder="Store Name" style={{ padding: 8 }} />
          <input required value={resubmitForm.gstin} onChange={(e) => setResubmitForm({ ...resubmitForm, gstin: e.target.value })} placeholder="GSTIN" style={{ padding: 8 }} />
          <input required value={resubmitForm.pickupAddress} onChange={(e) => setResubmitForm({ ...resubmitForm, pickupAddress: e.target.value })} placeholder="Pickup Address" style={{ gridColumn: 'span 2', padding: 8 }} />
          <button type="submit" className="sc-btn sc-btn-primary" style={{ gridColumn: 'span 2' }}>Resubmit KYC</button>
        </form>
      )}
    </div>
  );
}

export function DashboardPage() {
  const [days, setDays] = useState(30);
  const query = useQuery({
    queryKey: ['seller-dashboard', days],
    queryFn: () => sellerApi(`/seller/dashboard?days=${days}`)
  });

  if (query.isLoading) return <div className="sc-card">Loading merchant dashboard...</div>;
  const { kpis, chartSeries, seller } = query.data || {};

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>{seller?.storeName} · Dashboard</h1>
          <div style={{ fontSize: 12.5, color: '#475569' }}>
            Store Status: <strong>{seller?.status}</strong> · Account Health: <strong>{kpis?.accountHealthStatus}</strong>
          </div>
        </div>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ padding: '6px 10px', borderRadius: 6 }}>
          <option value={7}>Last 7 Days</option>
          <option value={30}>Last 30 Days</option>
          <option value={90}>Last 90 Days</option>
        </select>
      </div>

      <div className="sc-grid-kpi">
        {[
          { label: 'Sales Today', val: formatINR(kpis?.salesTodayPaise || 0) },
          { label: `Revenue (${days}d)`, val: formatINR(kpis?.revenuePeriodPaise || 0) },
          { label: 'Orders Awaiting Dispatch', val: kpis?.awaitingDispatch || 0 },
          { label: 'Units Sold', val: kpis?.unitsSold || 0 },
          { label: 'Conversion Rate', val: `${kpis?.conversionRatePct || 0}%` },
          { label: 'Featured-Offer Share', val: `${kpis?.featuredOfferSharePct || 0}%` },
          { label: 'Low Stock Alerts', val: kpis?.lowStockAlerts || 0 },
          { label: 'Returns / Cancellations', val: `${kpis?.returnsCount || 0} / ${kpis?.cancellations || 0}` },
          { label: 'Unread Buyer Tickets', val: kpis?.unreadTickets || 0 },
          { label: 'Upcoming Settlement', val: formatINR(kpis?.upcomingSettlementPaise || 0) }
        ].map((k) => (
          <div key={k.label} className="sc-card">
            <div style={{ fontSize: 12, color: '#475569' }}>{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{k.val}</div>
          </div>
        ))}
      </div>

      <div className="sc-card">
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Revenue & Orders Trend (Stored Sub-Order Events)</h2>
        <div style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartSeries || []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Area type="monotone" dataKey="revenueRupees" name="Revenue (₹)" stroke="#007185" fill="#bae6fd" strokeWidth={2} dot={{ r: 3 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function CataloguePage() {
  const { seller, showToast } = useSeller();
  const queryClient = useQueryClient();

  const offersQuery = useQuery({
    queryKey: ['seller-offers'],
    queryFn: () => sellerApi('/seller/offers')
  });

  const [newProd, setNewProd] = useState({
    title: '',
    departmentSlug: 'mobiles',
    brandName: '',
    description: '',
    v1Title: '128 GB · 8 GB RAM · Midnight',
    v1Sku: '',
    v1MrpRupees: '24999',
    v1PriceRupees: '19999',
    v1Stock: '15',
    v1Storage: '128 GB',
    v2Title: '256 GB · 12 GB RAM · Silver',
    v2Sku: '',
    v2MrpRupees: '28999',
    v2PriceRupees: '22999',
    v2Stock: '10',
    v2Storage: '256 GB'
  });

  const [csvText, setCsvText] = useState('skuCode,pricePaise,stockQty\nAST-NOVA-128-BLU,1899900,25');
  const [csvResult, setCsvResult] = useState(null);

  async function publishNewProduct(e) {
    e.preventDefault();
    try {
      const variants = [
        {
          title: newProd.v1Title,
          skuCode: newProd.v1Sku || `SKU-${Date.now()}-1`,
          attributes: newProd.departmentSlug === 'mobiles' ? { ram: '8 GB', storage: newProd.v1Storage, network: '5G' } : { variant: newProd.v1Title },
          mrpPaise: Math.round(Number(newProd.v1MrpRupees) * 100),
          pricePaise: Math.round(Number(newProd.v1PriceRupees) * 100),
          stockQty: Number(newProd.v1Stock)
        }
      ];
      if (newProd.v2Title.trim()) {
        variants.push({
          title: newProd.v2Title,
          skuCode: newProd.v2Sku || `SKU-${Date.now()}-2`,
          attributes: newProd.departmentSlug === 'mobiles' ? { ram: '12 GB', storage: newProd.v2Storage, network: '5G' } : { variant: newProd.v2Title },
          mrpPaise: Math.round(Number(newProd.v2MrpRupees) * 100),
          pricePaise: Math.round(Number(newProd.v2PriceRupees) * 100),
          stockQty: Number(newProd.v2Stock)
        });
      }
      await sellerApi('/seller/catalogue/products', {
        method: 'POST',
        body: {
          title: newProd.title,
          departmentSlug: newProd.departmentSlug,
          brandName: newProd.brandName,
          description: newProd.description,
          variants
        }
      });
      showToast('Product published to CartNest catalogue!');
      setNewProd({ ...newProd, title: '', brandName: '', description: '', v1Sku: '', v2Sku: '' });
      queryClient.invalidateQueries({ queryKey: ['seller-offers'] });
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  async function handleCsvImport(e) {
    e.preventDefault();
    try {
      const res = await sellerApi('/seller/catalogue/import', { method: 'POST', body: { csvText } });
      setCsvResult(res);
      queryClient.invalidateQueries({ queryKey: ['seller-offers'] });
    } catch (err) {
      setCsvResult(err.data || { errorCount: 1, errors: [{ row: 0, message: err.message }] });
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 22 }}>Catalogue & Multi-Variant Offer Management</h1>

      {seller?.status !== 'APPROVED' && (
        <div className="sc-card" style={{ background: '#fffbeb', borderColor: '#f59e0b' }}>
          Your store status is <strong>{seller?.status}</strong>. Publishing new offers requires Admin KYC approval.
        </div>
      )}

      {/* Propose / Publish New Multi-Variant Product */}
      <form onSubmit={publishNewProduct} className="sc-card" style={{ display: 'grid', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 17 }}>Publish New Shared Product (Supports 2 Variants)</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 8 }}>
          <input required placeholder="Product Title (e.g. BharatPhone Z5 5G)" value={newProd.title} onChange={(e) => setNewProd({ ...newProd, title: e.target.value })} style={{ padding: 7 }} />
          <select value={newProd.departmentSlug} onChange={(e) => setNewProd({ ...newProd, departmentSlug: e.target.value })} style={{ padding: 7 }}>
            {DEPARTMENTS.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
          </select>
          <input required placeholder="Brand Name" value={newProd.brandName} onChange={(e) => setNewProd({ ...newProd, brandName: e.target.value })} style={{ padding: 7 }} />
        </div>
        <textarea required rows={2} placeholder="Rich Product Description..." value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} style={{ padding: 7 }} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, background: '#f8fafc', padding: 10, borderRadius: 6 }}>
          <strong style={{ gridColumn: '1 / -1', fontSize: 12.5 }}>Variant 1</strong>
          <input required placeholder="Variant 1 Label" value={newProd.v1Title} onChange={(e) => setNewProd({ ...newProd, v1Title: e.target.value })} style={{ padding: 6 }} />
          <input placeholder="SKU (auto if blank)" value={newProd.v1Sku} onChange={(e) => setNewProd({ ...newProd, v1Sku: e.target.value })} style={{ padding: 6 }} />
          <input placeholder="Storage (e.g. 128 GB)" value={newProd.v1Storage} onChange={(e) => setNewProd({ ...newProd, v1Storage: e.target.value })} style={{ padding: 6 }} />
          <input required type="number" placeholder="MRP ₹" value={newProd.v1MrpRupees} onChange={(e) => setNewProd({ ...newProd, v1MrpRupees: e.target.value })} style={{ padding: 6 }} />
          <input required type="number" placeholder="Selling ₹" value={newProd.v1PriceRupees} onChange={(e) => setNewProd({ ...newProd, v1PriceRupees: e.target.value })} style={{ padding: 6 }} />
          <input required type="number" placeholder="Stock" value={newProd.v1Stock} onChange={(e) => setNewProd({ ...newProd, v1Stock: e.target.value })} style={{ padding: 6 }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, background: '#f8fafc', padding: 10, borderRadius: 6 }}>
          <strong style={{ gridColumn: '1 / -1', fontSize: 12.5 }}>Variant 2 (Optional)</strong>
          <input placeholder="Variant 2 Label" value={newProd.v2Title} onChange={(e) => setNewProd({ ...newProd, v2Title: e.target.value })} style={{ padding: 6 }} />
          <input placeholder="SKU 2 (auto if blank)" value={newProd.v2Sku} onChange={(e) => setNewProd({ ...newProd, v2Sku: e.target.value })} style={{ padding: 6 }} />
          <input placeholder="Storage (e.g. 256 GB)" value={newProd.v2Storage} onChange={(e) => setNewProd({ ...newProd, v2Storage: e.target.value })} style={{ padding: 6 }} />
          <input type="number" placeholder="MRP ₹" value={newProd.v2MrpRupees} onChange={(e) => setNewProd({ ...newProd, v2MrpRupees: e.target.value })} style={{ padding: 6 }} />
          <input type="number" placeholder="Selling ₹" value={newProd.v2PriceRupees} onChange={(e) => setNewProd({ ...newProd, v2PriceRupees: e.target.value })} style={{ padding: 6 }} />
          <input type="number" placeholder="Stock" value={newProd.v2Stock} onChange={(e) => setNewProd({ ...newProd, v2Stock: e.target.value })} style={{ padding: 6 }} />
        </div>

        <button type="submit" className="sc-btn sc-btn-primary" style={{ justifySelf: 'start' }} disabled={seller?.status !== 'APPROVED'}>
          Publish Product & Variants
        </button>
      </form>

      {/* Validated CSV Bulk Import & Export */}
      <form onSubmit={handleCsvImport} className="sc-card" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Bulk CSV Price & Inventory Update</h2>
          <a href="/api/v1/seller/catalogue/export" target="_blank" rel="noreferrer" className="sc-btn sc-btn-secondary">Export Offers CSV</a>
        </div>
        <textarea rows={4} value={csvText} onChange={(e) => setCsvText(e.target.value)} style={{ fontFamily: 'monospace', fontSize: 12, padding: 8 }} />
        <button type="submit" className="sc-btn sc-btn-dark" style={{ justifySelf: 'start' }}>Validate & Import CSV</button>
        {csvResult && (
          <div style={{ fontSize: 12.5, padding: 10, background: '#f8fafc', borderRadius: 6 }}>
            Updated: <strong>{csvResult.updatedCount || 0}</strong> · Errors: <strong>{csvResult.errorCount || 0}</strong>
            {(csvResult.errors || []).map((er, idx) => (
              <div key={idx} style={{ color: '#b91c1c' }}>Row {er.row} ({er.field}): {er.message}</div>
            ))}
          </div>
        )}
      </form>

      {/* Own Offers Table */}
      <div className="sc-card" style={{ overflowX: 'auto' }}>
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Your Active & Draft Offers ({offersQuery.data?.offers?.length || 0})</h2>
        <table className="sc-table">
          <thead>
            <tr><th>Product & Variant</th><th>SKU</th><th>Price</th><th>Stock (Avail/Res)</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {(offersQuery.data?.offers || []).map((o) => (
              <tr key={o.id}>
                <td><strong>{o.variant.product.title}</strong><br /><span style={{ color: '#475569', fontSize: 12 }}>{o.variant.title}</span></td>
                <td><code>{o.variant.skuCode}</code></td>
                <td>{formatINR(o.pricePaise)}</td>
                <td>{o.stockQty - o.reservedQty} / {o.reservedQty}</td>
                <td><strong>{o.status}</strong></td>
                <td>
                  <button
                    type="button"
                    className="sc-btn sc-btn-secondary"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    onClick={async () => {
                      const next = o.status === 'PUBLISHED' ? 'PAUSED' : 'PUBLISHED';
                      await sellerApi(`/seller/offers/${o.id}`, { method: 'PATCH', body: { status: next } });
                      queryClient.invalidateQueries({ queryKey: ['seller-offers'] });
                    }}
                  >
                    {o.status === 'PUBLISHED' ? 'Pause' : 'Publish'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
