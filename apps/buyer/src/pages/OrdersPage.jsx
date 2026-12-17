import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Package, RotateCcw, RefreshCw } from 'lucide-react';
import { formatINR, formatISTDateTime } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';

export function OrdersPage() {
  const { id: detailId } = useParams();
  const { user, addToCart, showToast, t } = useStorefront();
  const queryClient = useQueryClient();

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [returnTarget, setReturnTarget] = useState(null); // { orderId, item }
  const [returnForm, setReturnForm] = useState({ type: 'RETURN', reason: 'Damaged or defective', description: '' });

  const ordersQuery = useQuery({
    queryKey: ['buyer-orders', q, statusFilter],
    queryFn: () => apiRequest(`/orders?q=${encodeURIComponent(q)}&status=${encodeURIComponent(statusFilter)}`),
    enabled: Boolean(user) && !detailId
  });

  const singleQuery = useQuery({
    queryKey: ['buyer-order-detail', detailId],
    queryFn: () => apiRequest(`/orders/${detailId}`),
    enabled: Boolean(user) && Boolean(detailId)
  });

  if (!user) {
    return (
      <div className="cn-container" style={{ paddingTop: 28 }}>
        <div className="cn-card" style={{ textAlign: 'center', padding: 32 }}>
          <h1>Sign in to view your Orders</h1>
          <Link to="/login?next=/orders" className="cn-btn cn-btn-primary">Sign in</Link>
        </div>
      </div>
    );
  }

  async function handleCancelItem(orderId, itemId) {
    try {
      await apiRequest(`/orders/${orderId}/items/${itemId}/cancel`, { method: 'POST' });
      showToast('Item cancelled', 'success');
      queryClient.invalidateQueries({ queryKey: ['buyer-orders'] });
      queryClient.invalidateQueries({ queryKey: ['buyer-order-detail'] });
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  async function submitReturn(e) {
    e.preventDefault();
    try {
      await apiRequest(`/orders/${returnTarget.orderId}/returns`, {
        method: 'POST',
        body: { orderItemId: returnTarget.item.id, ...returnForm, quantity: 1 }
      });
      setReturnTarget(null);
      showToast('Return/replacement request submitted!', 'success');
      queryClient.invalidateQueries({ queryKey: ['buyer-orders'] });
      queryClient.invalidateQueries({ queryKey: ['buyer-order-detail'] });
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  async function retryPayment(orderId) {
    try {
      await apiRequest(`/orders/${orderId}/retry-payment`, { method: 'POST' });
      const res = await apiRequest('/payments/simulate', {
        method: 'POST',
        body: { orderId, outcome: 'SUCCESS', idempotencyKey: `retry_${orderId}_${Date.now()}` }
      });
      if (res.status === 'PAID') showToast('Retry payment succeeded!', 'success');
      queryClient.invalidateQueries({ queryKey: ['buyer-orders'] });
      queryClient.invalidateQueries({ queryKey: ['buyer-order-detail'] });
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  const renderOrderCard = (order) => (
    <article key={order.id} className="cn-card" style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingBottom: 10, borderBottom: '1px solid #e2e8f0', fontSize: 13 }}>
        <div>
          <strong>Order #{order.orderNumber}</strong> · Placed {formatISTDateTime(order.createdAt)}
        </div>
        <div>
          Total: <strong>{formatINR(order.totalPayablePaise)}</strong> · Payment: <strong>{order.paymentStatus}</strong>
          {order.refundedAmountPaise > 0 && (
            <span style={{ color: '#007600', marginLeft: 8 }}>
              (Refunded: {formatINR(order.refundedAmountPaise)})
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {!detailId && <Link to={`/orders/${order.id}`} className="cn-btn cn-btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}>Order Details</Link>}
          {order.paymentStatus === 'FAILED' && (
            <button type="button" className="cn-btn cn-btn-primary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => retryPayment(order.id)}>
              <RefreshCw size={12} /> Retry Payment
            </button>
          )}
        </div>
      </div>

      {order.subOrders.map((sub) => (
        <div key={sub.id} style={{ padding: '12px 0', borderBottom: '1px dashed #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <div style={{ fontSize: 13 }}>
              <Package size={14} style={{ display: 'inline', marginRight: 5 }} />
              <strong>Shipment {sub.subOrderNumber}</strong> · Sold by <strong>{sub.seller?.storeName}</strong> · Status:{' '}
              <span style={{ color: '#007600', fontWeight: 700 }}>{sub.fulfillmentStatus}</span>
              {sub.trackingNumber && <span style={{ marginLeft: 8, color: '#565959' }}>Tracking: <code>{sub.trackingNumber}</code> ({sub.carrierName})</span>}
            </div>
            <a
              href={`/api/v1/orders/${order.id}/suborders/${sub.id}/invoice`}
              target="_blank"
              rel="noreferrer"
              className="cn-btn cn-btn-secondary"
              style={{ padding: '4px 10px', fontSize: 12 }}
            >
              <FileText size={13} /> {t('orders.downloadInvoice')}
            </a>
          </div>

          {sub.items.map((item) => (
            <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img src={item.imageUrl} alt={item.productTitle} style={{ width: 56, height: 56, objectFit: 'contain', background: '#f8fafc', borderRadius: 6 }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{item.productTitle}</div>
                  <div style={{ fontSize: 12, color: '#565959' }}>
                    {item.variantTitle} · Qty {item.quantity} · Paid {formatINR(item.netPaidPaise)} · Status: {item.status}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="cn-btn cn-btn-secondary"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => addToCart({ offerId: item.offerId, quantity: 1 })}
                >
                  {t('orders.buyAgain')}
                </button>
                {['PLACED', 'CONFIRMED', 'PACKED'].includes(sub.fulfillmentStatus) && item.status === 'ACTIVE' && (
                  <button type="button" className="cn-btn cn-btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => handleCancelItem(order.id, item.id)}>
                    {t('orders.cancelItem')}
                  </button>
                )}
                {sub.fulfillmentStatus === 'DELIVERED' && item.status === 'ACTIVE' && (
                  <button
                    type="button"
                    className="cn-btn cn-btn-secondary"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => setReturnTarget({ orderId: order.id, item })}
                  >
                    <RotateCcw size={12} /> {t('orders.returnItem')}
                  </button>
                )}
              </div>
            </div>
          ))}

          {/* Shipment Timeline */}
          {detailId && sub.shipmentEvents?.length > 0 && (
            <div style={{ marginTop: 10, padding: '8px 12px', background: '#f8fafc', borderRadius: 6, fontSize: 12 }}>
              <strong>Shipment Timeline:</strong>
              {sub.shipmentEvents.map((ev) => (
                <div key={ev.id} style={{ marginTop: 4 }}>
                  <span style={{ color: '#007185', fontWeight: 700 }}>{ev.status}</span> · {ev.location} — {ev.description} ({formatISTDateTime(ev.eventTime)})
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </article>
  );

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      {detailId ? (
        <div>
          <Link to="/orders" style={{ display: 'inline-block', marginBottom: 10 }}>← Back to all orders</Link>
          {singleQuery.isLoading ? <div className="cn-card">Loading order...</div> : singleQuery.data?.order ? renderOrderCard(singleQuery.data.order) : <div className="cn-card">Order not found.</div>}
        </div>
      ) : (
        <div>
          <div className="cn-card" style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 22 }}>{t('orders.title')}</h1>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search order # or product..."
                style={{ padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              />
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '6px 8px', borderRadius: 6 }}>
                <option value="">All Statuses</option>
                <option value="PLACED">Placed</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="SHIPPED">Shipped</option>
                <option value="DELIVERED">Delivered</option>
                <option value="RETURN_REQUESTED">Return Requested</option>
                <option value="RETURNED">Returned</option>
              </select>
            </div>
          </div>

          {ordersQuery.isLoading ? (
            <div className="cn-card">Loading orders...</div>
          ) : ordersQuery.data?.orders?.length === 0 ? (
            <div className="cn-card">No matching orders found. <Link to="/deals">Start shopping</Link></div>
          ) : (
            (ordersQuery.data?.orders || []).map(renderOrderCard)
          )}
        </div>
      )}

      {returnTarget && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1400, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <form onSubmit={submitReturn} className="cn-card" style={{ width: 'min(460px, 100%)', display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Return / Exchange / Replace Item</h2>
            <div style={{ fontSize: 13 }}>{returnTarget.item.productTitle}</div>
            <select value={returnForm.type} onChange={(e) => setReturnForm({ ...returnForm, type: e.target.value })} style={{ padding: 7 }}>
              <option value="RETURN">Return for Refund</option>
              <option value="REPLACEMENT">Free Replacement</option>
              <option value="EXCHANGE">Size / Variant Exchange</option>
            </select>
            <input required value={returnForm.reason} onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })} placeholder="Reason" style={{ padding: 7 }} />
            <textarea required rows={3} value={returnForm.description} onChange={(e) => setReturnForm({ ...returnForm, description: e.target.value })} placeholder="Describe issue for seller inspection..." style={{ padding: 7 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="cn-btn cn-btn-primary">Submit Request</button>
              <button type="button" className="cn-btn cn-btn-secondary" onClick={() => setReturnTarget(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
