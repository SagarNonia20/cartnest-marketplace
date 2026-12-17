import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, RotateCcw, Gift } from 'lucide-react';
import { formatINR } from '@cartnest/shared';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { apiRequest } from '../lib/api.js';

export function CartPage() {
  const { cart, refetchCart, user, showToast, t } = useStorefront();
  const navigate = useNavigate();
  const [lastRemoved, setLastRemoved] = useState(null);

  async function updateItem(id, patch) {
    try {
      await apiRequest(`/cart/items/${id}`, { method: 'PATCH', body: patch });
      await refetchCart();
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  async function removeItem(item) {
    try {
      const res = await apiRequest(`/cart/items/${item.id}`, { method: 'DELETE' });
      setLastRemoved({ ...res.removedItem, title: item.product.title });
      await refetchCart();
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  async function undoRemove() {
    if (!lastRemoved) return;
    await apiRequest('/cart/items', {
      method: 'POST',
      body: {
        offerId: lastRemoved.offerId,
        quantity: lastRemoved.quantity,
        isGift: lastRemoved.isGift,
        giftMessage: lastRemoved.giftMessage
      }
    });
    setLastRemoved(null);
    await refetchCart();
    showToast('Item restored to cart', 'success');
  }

  const activeItems = cart.activeItems || [];
  const savedItems = cart.savedItems || [];

  return (
    <div className="cn-container" style={{ paddingTop: 16 }}>
      {lastRemoved && (
        <div className="cn-card" style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fefce8' }}>
          <span>Removed <strong>{lastRemoved.title}</strong> from your Cart.</span>
          <button type="button" className="cn-btn cn-btn-secondary" onClick={undoRemove}>
            <RotateCcw size={14} /> {t('cart.undo')}
          </button>
        </div>
      )}

      <div className="cn-split-sidebar">
        <div style={{ display: 'grid', gap: 16 }}>
          <section className="cn-card">
            <h1 style={{ margin: '0 0 12px', fontSize: 22 }}>{t('cart.title')}</h1>

            {activeItems.length === 0 ? (
              <div style={{ padding: '20px 0' }}>
                <p style={{ marginTop: 0 }}>{t('cart.empty')}</p>
                <Link to="/deals" className="cn-btn cn-btn-primary">Explore Today&apos;s Deals</Link>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {activeItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '28px 100px 1fr',
                      gap: 12,
                      paddingBottom: 14,
                      borderBottom: '1px solid #e2e8f0'
                    }}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.product.title}`}
                      checked={item.isSelected}
                      onChange={(e) => updateItem(item.id, { isSelected: e.target.checked })}
                      style={{ marginTop: 8 }}
                    />
                    <Link to={`/product/${item.product.slug}`}>
                      <img src={item.variant.imageUrl} alt={item.product.title} style={{ width: 96, height: 96, objectFit: 'contain', background: '#f8fafc', borderRadius: 6 }} />
                    </Link>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                        <Link to={`/product/${item.product.slug}`} style={{ fontWeight: 700, fontSize: 15, color: '#0f1111' }}>
                          {item.product.title}
                        </Link>
                        <strong style={{ fontSize: 17 }}>{formatINR(item.lineSubtotalPaise)}</strong>
                      </div>
                      <div style={{ fontSize: 12, color: '#565959', marginTop: 2 }}>
                        Variant: {item.variant.title} · Sold by <Link to={`/seller/${item.seller.slug}`}>{item.seller.storeName}</Link>
                      </div>
                      <div style={{ fontSize: 12, color: item.isAvailable ? '#007600' : '#cc0c39', fontWeight: 600, marginTop: 3 }}>
                        {item.isAvailable ? `In stock (${item.availableStock} available)` : `Only ${item.availableStock} available`}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
                        <label style={{ fontSize: 12.5 }}>
                          Qty:
                          <select
                            value={item.quantity}
                            onChange={(e) => updateItem(item.id, { quantity: Number(e.target.value) })}
                            style={{ marginLeft: 6, padding: '3px 6px', borderRadius: 4 }}
                          >
                            {Array.from({ length: Math.min(10, Math.max(1, item.availableStock)) }, (_, i) => i + 1).map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                        <button type="button" className="cn-btn cn-btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => removeItem(item)}>
                          <Trash2 size={13} /> {t('cart.delete')}
                        </button>
                        <button type="button" className="cn-btn cn-btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => updateItem(item.id, { savedForLater: true })}>
                          {t('cart.saveForLater')}
                        </button>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={item.isGift}
                            onChange={(e) => updateItem(item.id, { isGift: e.target.checked })}
                          />
                          <Gift size={13} /> Gift Wrap
                        </label>
                      </div>

                      {item.isGift && (
                        <input
                          type="text"
                          defaultValue={item.giftMessage}
                          placeholder="Add optional gift message (saved on blur)"
                          onBlur={(e) => updateItem(item.id, { giftMessage: e.target.value })}
                          style={{ marginTop: 8, width: '100%', maxWidth: 380, padding: '5px 8px', border: '1px solid #cbd5e1', borderRadius: 4, fontSize: 12 }}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {savedItems.length > 0 && (
            <section className="cn-card">
              <h2 style={{ marginTop: 0, fontSize: 18 }}>Saved for later ({savedItems.length})</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {savedItems.map((si) => (
                  <div key={si.id} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}>
                    <img src={si.variant.imageUrl} alt={si.product.title} style={{ width: '100%', height: 110, objectFit: 'contain' }} />
                    <div style={{ fontSize: 13, fontWeight: 700, marginTop: 6 }}>{si.product.title}</div>
                    <div style={{ fontWeight: 700, margin: '4px 0' }}>{formatINR(si.unitPricePaise)}</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="cn-btn cn-btn-primary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => updateItem(si.id, { savedForLater: false })}>
                        Move to Cart
                      </button>
                      <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => removeItem(si)}>
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Cart Summary Box */}
        <aside className="cn-card" style={{ position: 'sticky', top: 112 }}>
          <div style={{ fontSize: 16 }}>
            {t('cart.subtotal')} ({cart.selectedCount || 0} items):{' '}
            <strong style={{ fontSize: 19 }}>{formatINR(cart.selectedSubtotalPaise || 0)}</strong>
          </div>
          {cart.sellerCount > 1 && (
            <div style={{ fontSize: 12, color: '#007185', marginTop: 6 }}>
              Items come from {cart.sellerCount} sellers and will arrive in separate seller shipments from one checkout.
            </div>
          )}
          <button
            type="button"
            className="cn-btn cn-btn-primary"
            style={{ width: '100%', marginTop: 14 }}
            disabled={!cart.selectedCount}
            onClick={() => {
              if (!user) navigate('/login?next=/checkout');
              else navigate('/checkout');
            }}
          >
            {t('cart.proceedToBuy')}
          </button>
        </aside>
      </div>
    </div>
  );
}
