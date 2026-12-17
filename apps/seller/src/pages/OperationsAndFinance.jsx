import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatINR, formatISTDateTime } from '@cartnest/shared';
import { sellerApi } from '../lib/api.js';
import { useSeller } from '../context/SellerContext.jsx';

export function InventoryPage() {
  const { showToast } = useSeller();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['seller-inventory'], queryFn: () => sellerApi('/seller/inventory') });

  async function adjust(offerId, deltaQty) {
    try {
      await sellerApi(`/seller/inventory/${offerId}/adjust`, {
        method: 'POST',
        body: { deltaQty, reason: deltaQty > 0 ? 'Manual Restock' : 'Damaged Stock Writeoff' }
      });
      queryClient.invalidateQueries({ queryKey: ['seller-inventory'] });
      showToast('Inventory adjusted');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  return (
    <div className="sc-card" style={{ overflowX: 'auto' }}>
      <h1 style={{ marginTop: 0, fontSize: 22 }}>Inventory by SKU & Warehouse</h1>
      <table className="sc-table">
        <thead>
          <tr><th>Product</th><th>SKU</th><th>Warehouse</th><th>Available</th><th>Reserved</th><th>Alert</th><th>Restock</th></tr>
        </thead>
        <tbody>
          {(query.data?.offers || []).map((o) => {
            const avail = o.stockQty - o.reservedQty;
            return (
              <tr key={o.id}>
                <td>{o.variant.product.title} ({o.variant.title})</td>
                <td><code>{o.variant.skuCode}</code></td>
                <td>{o.warehouse?.name || 'Primary'}</td>
                <td><strong>{avail}</strong></td>
                <td>{o.reservedQty}</td>
                <td>{avail <= o.lowStockThreshold ? <span style={{ color: '#b91c1c', fontWeight: 700 }}>LOW STOCK</span> : 'Healthy'}</td>
                <td>
                  <button type="button" className="sc-btn sc-btn-secondary" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => adjust(o.id, 10)}>
                    +10 Units
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SellerOrdersPage() {
  const { showToast } = useSeller();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['seller-orders'], queryFn: () => sellerApi('/seller/orders') });
  const [slipOrder, setSlipOrder] = useState(null);

  async function fulfill(subOrderId, action) {
    try {
      await sellerApi(`/seller/orders/${subOrderId}/fulfill`, {
        method: 'PATCH',
        body: { action, carrierName: 'CartNest Express' }
      });
      queryClient.invalidateQueries({ queryKey: ['seller-orders'] });
      showToast(`Shipment updated: ${action}`);
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <h1 style={{ margin: 0, fontSize: 22 }}>Order Queue & Fulfilment</h1>
      {(query.data?.orders || []).map((sub) => (
        <div key={sub.id} className="sc-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <div>
              <strong>{sub.subOrderNumber}</strong> (Order {sub.order?.orderNumber}) · Payment: <strong>{sub.order?.paymentStatus}</strong> · Status: <strong>{sub.fulfillmentStatus}</strong>
              {sub.trackingNumber && <span> · Tracking: <code>{sub.trackingNumber}</code></span>}
            </div>
            <strong>Net: {formatINR(sub.netTotalPaise)}</strong>
          </div>

          {sub.items.map((item) => (
            <div key={item.id} style={{ fontSize: 13, padding: '4px 0' }}>
              • {item.productTitle} ({item.variantTitle}) × {item.quantity} — {formatINR(item.netPaidPaise)}
            </div>
          ))}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {sub.fulfillmentStatus === 'PLACED' && <button type="button" className="sc-btn sc-btn-secondary" onClick={() => fulfill(sub.id, 'CONFIRM')}>Confirm</button>}
            {['PLACED', 'CONFIRMED'].includes(sub.fulfillmentStatus) && <button type="button" className="sc-btn sc-btn-secondary" onClick={() => fulfill(sub.id, 'PACK')}>Pack</button>}
            {['CONFIRMED', 'PACKED'].includes(sub.fulfillmentStatus) && <button type="button" className="sc-btn sc-btn-primary" onClick={() => fulfill(sub.id, 'SHIP')}>Dispatch & Generate Tracking</button>}
            {sub.fulfillmentStatus === 'SHIPPED' && <button type="button" className="sc-btn sc-btn-primary" onClick={() => fulfill(sub.id, 'DELIVER')}>Mark Delivered</button>}
            {sub.order?.paymentMethod === 'COD' && !sub.codCollected && <button type="button" className="sc-btn sc-btn-dark" onClick={() => fulfill(sub.id, 'COLLECT_COD')}>Confirm COD Collected</button>}
            <button type="button" className="sc-btn sc-btn-secondary" onClick={() => setSlipOrder(sub)}>Packing Slip / Label</button>
          </div>
        </div>
      ))}

      {slipOrder && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1000 }} onClick={() => setSlipOrder(null)}>
          <div className="sc-card" style={{ width: 'min(500px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>Shipping Label & Packing Slip</h2>
            <p><strong>AWB / Tracking:</strong> {slipOrder.trackingNumber || 'PENDING DISPATCH'} ({slipOrder.carrierName || 'CartNest Logistics'})</p>
            <p><strong>Invoice:</strong> {slipOrder.invoiceNumber}</p>
            <p><strong>Deliver To:</strong> {slipOrder.order?.addressSnapshot?.fullName}, {slipOrder.order?.addressSnapshot?.city} - {slipOrder.order?.addressSnapshot?.pinCode}</p>
            <button type="button" className="sc-btn sc-btn-primary" onClick={() => setSlipOrder(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SellerReturnsAndSupportPage() {
  const { showToast } = useSeller();
  const queryClient = useQueryClient();
  const returnsQ = useQuery({ queryKey: ['seller-returns'], queryFn: () => sellerApi('/seller/returns') });
  const reviewsQ = useQuery({ queryKey: ['seller-reviews'], queryFn: () => sellerApi('/seller/reviews') });
  const [replyText, setReplyText] = useState({});

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="sc-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Returns Inspection & Refunds</h1>
        {(returnsQ.data?.returns || []).length === 0 ? <p>No return requests yet.</p> : (
          <div style={{ display: 'grid', gap: 10 }}>
            {returnsQ.data.returns.map((r) => (
              <div key={r.id} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 12 }}>
                <strong>{r.returnNumber} · {r.orderItem.productTitle}</strong> · Refund Amount: <strong>{formatINR(r.refundAmountPaise)}</strong> · Status: <strong>{r.status}</strong>
                <div style={{ fontSize: 12.5, color: '#475569', margin: '4px 0 8px' }}>Reason: {r.reason} — {r.description}</div>
                {r.status !== 'REFUNDED' && r.status !== 'REJECTED' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="sc-btn sc-btn-primary"
                      onClick={async () => {
                        await sellerApi(`/seller/returns/${r.id}/decision`, { method: 'POST', body: { decision: 'INSPECT_AND_REFUND', note: 'Verified condition' } });
                        queryClient.invalidateQueries({ queryKey: ['seller-returns'] });
                        showToast('Return inspected & refunded');
                      }}
                    >
                      Approve Inspection & Refund {formatINR(r.refundAmountPaise)}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sc-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Customer Product Reviews (Reply)</h2>
        {(reviewsQ.data?.reviews || []).slice(0, 8).map((rev) => (
          <div key={rev.id} style={{ borderBottom: '1px solid #e2e8f0', padding: '10px 0' }}>
            <div><strong>{rev.product?.title}</strong> — ★ {rev.rating} · {rev.title}</div>
            <div style={{ fontSize: 13 }}>{rev.body}</div>
            {rev.sellerReply ? (
              <div style={{ fontSize: 12.5, color: '#007185', marginTop: 4 }}>Replied: {rev.sellerReply}</div>
            ) : (
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <input
                  placeholder="Write official seller response..."
                  value={replyText[rev.id] || ''}
                  onChange={(e) => setReplyText({ ...replyText, [rev.id]: e.target.value })}
                  style={{ flex: 1, padding: 6 }}
                />
                <button
                  type="button"
                  className="sc-btn sc-btn-secondary"
                  onClick={async () => {
                    await sellerApi(`/seller/reviews/${rev.id}/reply`, { method: 'POST', body: { reply: replyText[rev.id] } });
                    queryClient.invalidateQueries({ queryKey: ['seller-reviews'] });
                    showToast('Reply published');
                  }}
                >
                  Reply
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SellerMarketingAndSettlementsPage({ mode = 'settlements' }) {
  const { showToast } = useSeller();
  const queryClient = useQueryClient();
  const settleQ = useQuery({ queryKey: ['seller-settlements'], queryFn: () => sellerApi('/seller/settlements'), enabled: mode === 'settlements' });
  const campQ = useQuery({ queryKey: ['seller-campaigns'], queryFn: () => sellerApi('/seller/campaigns'), enabled: mode === 'marketing' });
  const [campForm, setCampForm] = useState({ name: '', budgetRupees: '5000', bidRupees: '10' });

  if (mode === 'marketing') {
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <div className="sc-card">
          <h1 style={{ marginTop: 0, fontSize: 22 }}>Sponsored Product Ads & Coupons</h1>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await sellerApi('/seller/campaigns', {
                method: 'POST',
                body: {
                  name: campForm.name,
                  budgetPaise: Math.round(Number(campForm.budgetRupees) * 100),
                  bidCpcPaise: Math.round(Number(campForm.bidRupees) * 100)
                }
              });
              setCampForm({ name: '', budgetRupees: '5000', bidRupees: '10' });
              queryClient.invalidateQueries({ queryKey: ['seller-campaigns'] });
              showToast('Campaign launched');
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
          >
            <input required placeholder="Campaign Name" value={campForm.name} onChange={(e) => setCampForm({ ...campForm, name: e.target.value })} style={{ padding: 7 }} />
            <input required type="number" placeholder="Budget ₹" value={campForm.budgetRupees} onChange={(e) => setCampForm({ ...campForm, budgetRupees: e.target.value })} style={{ padding: 7 }} />
            <input required type="number" placeholder="CPC Bid ₹" value={campForm.bidRupees} onChange={(e) => setCampForm({ ...campForm, bidRupees: e.target.value })} style={{ padding: 7 }} />
            <button type="submit" className="sc-btn sc-btn-primary">Create Campaign</button>
          </form>
        </div>
        <div className="sc-card">
          <table className="sc-table">
            <thead><tr><th>Campaign</th><th>Budget</th><th>Spent</th><th>Impressions</th><th>Clicks</th><th>Conversions</th><th>Status</th></tr></thead>
            <tbody>
              {(campQ.data?.campaigns || []).map((c) => (
                <tr key={c.id}><td>{c.name}</td><td>{formatINR(c.budgetPaise)}</td><td>{formatINR(c.spentPaise)}</td><td>{c.impressions}</td><td>{c.clicks}</td><td>{c.conversions}</td><td>{c.status}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const s = settleQ.data?.summary || {};
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="sc-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Settlement Ledger & Payouts</h1>
          <button
            type="button"
            className="sc-btn sc-btn-primary"
            disabled={!s.pendingPayoutPaise || s.pendingPayoutPaise <= 0}
            onClick={async () => {
              await sellerApi('/seller/settlements/payout-simulate', { method: 'POST' });
              queryClient.invalidateQueries({ queryKey: ['seller-settlements'] });
              showToast('Simulated NEFT/IMPS payout settled!');
            }}
          >
            Simulate Payout ({formatINR(s.pendingPayoutPaise || 0)})
          </button>
        </div>

        <div className="sc-grid-kpi" style={{ marginTop: 14 }}>
          <div className="sc-card"><div>Gross Sales</div><strong>{formatINR(s.grossSalesPaise || 0)}</strong></div>
          <div className="sc-card"><div>Promo Discounts</div><strong>{formatINR(s.discountSharePaise || 0)}</strong></div>
          <div className="sc-card"><div>Commission Fees</div><strong>{formatINR(s.commissionFeesPaise || 0)}</strong></div>
          <div className="sc-card"><div>Refunds & Adjustments</div><strong>{formatINR((s.refundsPaise || 0) + (s.adjustmentsPaise || 0))}</strong></div>
          <div className="sc-card"><div>Net Earnings</div><strong>{formatINR(s.netEarningsPaise || 0)}</strong></div>
          <div className="sc-card"><div>Paid Out</div><strong>{formatINR(s.paidOutPaise || 0)}</strong></div>
        </div>
      </div>

      <div className="sc-card" style={{ overflowX: 'auto' }}>
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Order-Line Traceable Ledger Entries</h2>
        <table className="sc-table">
          <thead><tr><th>Date</th><th>Sub-Order</th><th>Type</th><th>Description</th><th>Amount (INR)</th></tr></thead>
          <tbody>
            {(settleQ.data?.entries || []).map((e) => (
              <tr key={e.id}>
                <td>{formatISTDateTime(e.createdAt)}</td>
                <td><code>{e.subOrder?.subOrderNumber || '—'}</code></td>
                <td>{e.entryType}</td>
                <td>{e.description}</td>
                <td style={{ color: e.amountPaise >= 0 ? '#059669' : '#b91c1c', fontWeight: 700 }}>{formatINR(e.amountPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
