import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { formatINR, INDIAN_STATES } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';

export function CheckoutPage() {
  const { user, authLoading, refetchCart, showToast, t } = useStorefront();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const isBuyNow = searchParams.get('mode') === 'buy-now';
  const buyNowOfferId = isBuyNow ? searchParams.get('offerId') : null;
  const buyNowQuantity = isBuyNow ? Number(searchParams.get('qty') || 1) : 1;

  const [addressId, setAddressId] = useState('');
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddr, setNewAddr] = useState({
    fullName: '',
    mobile: '',
    pinCode: '',
    line1: '',
    line2: '',
    landmark: '',
    city: '',
    state: 'Karnataka',
    deliveryInstructions: '',
    isDefault: true
  });

  const [deliverySpeed, setDeliverySpeed] = useState('STANDARD');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [giftCardInput, setGiftCardInput] = useState('');
  const [appliedGiftCard, setAppliedGiftCard] = useState('');
  const [useStoreCredit, setUseStoreCredit] = useState(false);
  const [businessGstin, setBusinessGstin] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('RAZORPAY_UPI');

  const [idempotencyKey] = useState(() => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [gatewayOrder, setGatewayOrder] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) {
      navigate(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [authLoading, user, navigate]);

  const profileQuery = useQuery({
    queryKey: ['buyer-profile-checkout'],
    queryFn: () => apiRequest('/account/profile'),
    enabled: Boolean(user)
  });

  useEffect(() => {
    if (profileQuery.data?.addresses?.length && !addressId) {
      const def = profileQuery.data.addresses.find((a) => a.isDefault) || profileQuery.data.addresses[0];
      setAddressId(def.id);
    }
    if (user?.businessGstin && !businessGstin) {
      setBusinessGstin(user.businessGstin);
    }
  }, [profileQuery.data, addressId, user?.businessGstin, businessGstin]);

  const previewQuery = useQuery({
    queryKey: ['checkout-preview', addressId, deliverySpeed, appliedCoupon, useStoreCredit, appliedGiftCard, buyNowOfferId, buyNowQuantity],
    queryFn: () =>
      apiRequest('/checkout/preview', {
        method: 'POST',
        body: {
          addressId: addressId || undefined,
          deliverySpeed,
          couponCode: appliedCoupon,
          useStoreCredit,
          giftCardCode: appliedGiftCard,
          buyNowOfferId,
          buyNowQuantity
        }
      }),
    enabled: Boolean(user)
  });

  const preview = previewQuery.data?.preview;

  async function saveNewAddress(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/account/addresses', { method: 'POST', body: newAddr });
      setAddressId(res.address.id);
      setShowNewAddress(false);
      profileQuery.refetch();
      showToast('Address added', 'success');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  async function handleConfirmOrder() {
    if (!preview) return;
    setCheckoutError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/checkout/confirm', {
        method: 'POST',
        body: {
          idempotencyKey,
          expectedTotalPaise: preview.totalPayablePaise,
          addressId: addressId || preview.address?.id,
          deliverySpeed,
          paymentMethod,
          couponCode: appliedCoupon,
          useStoreCredit,
          giftCardCode: appliedGiftCard,
          businessGstin: businessGstin || undefined,
          buyNowOfferId,
          buyNowQuantity
        }
      });

      const order = res.order;
      setCreatedOrder(order);

      if (order.paymentStatus === 'COD_PENDING' || order.paymentStatus === 'PAID') {
        await refetchCart();
        navigate(`/orders/${order.id}`);
        return;
      }

      // Online payment -> create gateway order & open Local Simulator / Razorpay Test dialog
      const gwRes = await apiRequest('/payments/create-order', {
        method: 'POST',
        body: { orderId: order.id }
      });
      setGatewayOrder(gwRes.paymentOrder);
    } catch (err) {
      if (err.code === 'TOTAL_CHANGED') {
        previewQuery.refetch();
        setCheckoutError('Prices or shipping changed before payment. Please review the updated total and confirm again.');
      } else {
        setCheckoutError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function simulatePaymentOutcome(outcome) {
    if (!createdOrder) return;
    setSubmitting(true);
    try {
      const res = await apiRequest('/payments/simulate', {
        method: 'POST',
        body: {
          orderId: createdOrder.id,
          gatewayOrderId: gatewayOrder?.gatewayOrderId,
          outcome,
          idempotencyKey: `sim_${createdOrder.id}_${outcome}_${Date.now()}`
        }
      });
      await refetchCart();
      if (res.status === 'PAID') {
        showToast('Payment verified & order confirmed!', 'success');
      } else {
        showToast(`Payment ${outcome.toLowerCase()}. Inventory reservation updated.`, 'warn');
      }
      navigate(`/orders/${createdOrder.id}`);
    } catch (err) {
      setCheckoutError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading || !user) return <div className="cn-container" style={{ padding: 32 }}>Loading checkout...</div>;

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <h1 style={{ fontSize: 22, marginTop: 0 }}>
        {t('checkout.title')} {isBuyNow ? '· Buy Now (Existing Cart Preserved)' : ''}
      </h1>

      <div className="cn-split-sidebar">
        <div style={{ display: 'grid', gap: 14 }}>
          {/* 1. Delivery Address */}
          <section className="cn-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>{t('checkout.deliveryAddress')}</h2>
              <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => setShowNewAddress((s) => !s)}>
                {showNewAddress ? 'Cancel' : '+ Add New Address'}
              </button>
            </div>

            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              {(profileQuery.data?.addresses || []).map((addr) => (
                <label
                  key={addr.id}
                  style={{
                    display: 'flex',
                    gap: 10,
                    padding: 10,
                    borderRadius: 8,
                    border: addr.id === addressId ? '2px solid #e77600' : '1px solid #cbd5e1',
                    background: addr.id === addressId ? '#fef8f2' : '#fff',
                    cursor: 'pointer'
                  }}
                >
                  <input type="radio" name="addr" checked={addr.id === addressId} onChange={() => setAddressId(addr.id)} />
                  <div style={{ fontSize: 13 }}>
                    <strong>{addr.fullName}</strong> ({addr.mobile})<br />
                    {addr.line1}, {addr.line2}, {addr.city}, {addr.state} - <strong>{addr.pinCode}</strong>
                    {addr.deliveryInstructions && <div style={{ color: '#565959', fontSize: 12 }}>Note: {addr.deliveryInstructions}</div>}
                  </div>
                </label>
              ))}
            </div>

            {showNewAddress && (
              <form onSubmit={saveNewAddress} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
                <input required placeholder="Full name" value={newAddr.fullName} onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })} style={{ padding: 7 }} />
                <input required placeholder="10-digit Mobile" value={newAddr.mobile} onChange={(e) => setNewAddr({ ...newAddr, mobile: e.target.value })} style={{ padding: 7 }} />
                <input required placeholder="6-digit PIN code" maxLength={6} value={newAddr.pinCode} onChange={(e) => setNewAddr({ ...newAddr, pinCode: e.target.value })} style={{ padding: 7 }} />
                <input required placeholder="City" value={newAddr.city} onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })} style={{ padding: 7 }} />
                <input required placeholder="House / Flat / Building" value={newAddr.line1} onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })} style={{ gridColumn: 'span 2', padding: 7 }} />
                <input required placeholder="Area / Street / Sector" value={newAddr.line2} onChange={(e) => setNewAddr({ ...newAddr, line2: e.target.value })} style={{ gridColumn: 'span 2', padding: 7 }} />
                <select value={newAddr.state} onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })} style={{ padding: 7 }}>
                  {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <input placeholder="Delivery instructions (optional)" value={newAddr.deliveryInstructions} onChange={(e) => setNewAddr({ ...newAddr, deliveryInstructions: e.target.value })} style={{ padding: 7 }} />
                <button type="submit" className="cn-btn cn-btn-primary" style={{ gridColumn: 'span 2' }}>Save & Deliver to This Address</button>
              </form>
            )}
          </section>

          {/* 2. Delivery Speed & Multi-Seller Shipments */}
          <section className="cn-card">
            <h2 style={{ margin: '0 0 10px', fontSize: 16 }}>{t('checkout.deliveryOptions')}</h2>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                <input type="radio" checked={deliverySpeed === 'STANDARD'} onChange={() => setDeliverySpeed('STANDARD')} />
                Standard Delivery ({preview?.hasActiveMembership ? 'Free Plus' : 'Free ≥ ₹499'})
              </label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                <input type="radio" checked={deliverySpeed === 'EXPRESS'} onChange={() => setDeliverySpeed('EXPRESS')} />
                1-Day Express ({preview?.hasActiveMembership ? 'Free Plus' : '₹99'})
              </label>
              {preview?.pinInfo?.grocerySlotEligible && (
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                  <input type="radio" checked={deliverySpeed === 'SCHEDULED_GROCERY'} onChange={() => setDeliverySpeed('SCHEDULED_GROCERY')} />
                  Tomorrow Morning Slot (7 AM – 9 AM)
                </label>
              )}
            </div>

            {preview?.shipments?.map((sh, idx) => (
              <div key={sh.sellerId} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 10, marginTop: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#007600' }}>
                  Shipment {idx + 1} · Fulfilled by {sh.sellerName} · Estimated delivery in {sh.etaDays} day(s)
                </div>
                {sh.items.map((item) => (
                  <div key={item.offerId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 6 }}>
                    <span>{item.productTitle} ({item.variantTitle}) × {item.quantity}</span>
                    <strong>{formatINR(item.netPaidPaise)}</strong>
                  </div>
                ))}
              </div>
            ))}
          </section>

          {/* 3. Coupons, Store Credit & Payment Method */}
          <section className="cn-card">
            <h2 style={{ margin: '0 0 10px', fontSize: 16 }}>{t('checkout.paymentMethod')}</h2>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Promo code (e.g. SAVE10)"
                style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              />
              <button type="button" className="cn-btn cn-btn-secondary" onClick={() => setAppliedCoupon(couponInput.trim())}>Apply Coupon</button>
              <input
                type="text"
                value={giftCardInput}
                onChange={(e) => setGiftCardInput(e.target.value)}
                placeholder="Gift card (CNGIFT1000)"
                style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              />
              <button type="button" className="cn-btn cn-btn-secondary" onClick={() => setAppliedGiftCard(giftCardInput.trim())}>Apply Gift Card</button>
            </div>

            {preview?.couponError && <div style={{ color: '#cc0c39', fontSize: 12.5, marginBottom: 6 }}>{preview.couponError}</div>}
            {preview?.giftCardError && <div style={{ color: '#cc0c39', fontSize: 12.5, marginBottom: 6 }}>{preview.giftCardError}</div>}

            {preview?.availableStoreCreditPaise > 0 && (
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, marginBottom: 10 }}>
                <input type="checkbox" checked={useStoreCredit} onChange={(e) => setUseStoreCredit(e.target.checked)} />
                <span>Use Store Credit Balance ({formatINR(preview.availableStoreCreditPaise)})</span>
              </label>
            )}

            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 12.5, display: 'block', marginBottom: 4 }}>Business GSTIN for Input Tax Credit Invoice (Optional)</label>
              <input
                type="text"
                maxLength={15}
                value={businessGstin}
                onChange={(e) => setBusinessGstin(e.target.value.toUpperCase())}
                placeholder="15-digit GSTIN"
                style={{ padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 6, width: 240 }}
              />
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              {[
                { id: 'RAZORPAY_UPI', label: 'UPI (GPay, PhonePe, Paytm, BHIM via Razorpay Test / Local Simulator)' },
                { id: 'RAZORPAY_CARD', label: 'Credit / Debit Card (Tokenised Gateway — No raw CVV stored)' },
                { id: 'RAZORPAY_NETBANKING', label: 'Indian Net Banking (HDFC, ICICI, SBI, Axis)' },
                { id: 'RAZORPAY_WALLET', label: 'Mobile Wallets & Pay Later' },
                { id: 'RAZORPAY_EMI', label: 'No-Cost & Standard EMI' },
                { id: 'COD', label: `Cash on Delivery (COD) ${preview && !preview.codAllowed ? '— Unavailable for this PIN/total' : ''}`, disabled: preview && !preview.codAllowed }
              ].map((m) => (
                <label key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, opacity: m.disabled ? 0.5 : 1 }}>
                  <input type="radio" name="payMethod" disabled={m.disabled} checked={paymentMethod === m.id} onChange={() => setPaymentMethod(m.id)} />
                  <span>{m.label}</span>
                </label>
              ))}
            </div>
          </section>
        </div>

        {/* Right Summary Box */}
        <aside className="cn-card" style={{ position: 'sticky', top: 112 }}>
          <h2 style={{ margin: '0 0 10px', fontSize: 17 }}>Order Summary</h2>
          {previewQuery.isLoading ? (
            <p>Calculating totals...</p>
          ) : preview ? (
            <div style={{ display: 'grid', gap: 7, fontSize: 13 }}>
              {!preview.pinInfo.isServiceable && (
                <div style={{ background: '#fef2f2', color: '#991b1b', padding: 8, borderRadius: 6, fontSize: 12 }}>
                  <AlertTriangle size={14} style={{ display: 'inline', marginRight: 4 }} />
                  {preview.pinInfo.message}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Items Subtotal (GST inclusive):</span>
                <span>{formatINR(preview.subtotalPaise)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#007600' }}>
                <span>Coupon Savings:</span>
                <span>-{formatINR(preview.couponDiscountPaise)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Shipping Fee:</span>
                <span>{preview.shippingFeePaise === 0 ? 'FREE' : formatINR(preview.shippingFeePaise)}</span>
              </div>
              {preview.giftCardUsedPaise > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#007600' }}>
                  <span>Gift Card Applied:</span>
                  <span>-{formatINR(preview.giftCardUsedPaise)}</span>
                </div>
              )}
              {preview.storeCreditUsedPaise > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#007600' }}>
                  <span>Store Credit Applied:</span>
                  <span>-{formatINR(preview.storeCreditUsedPaise)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#565959' }}>
                <span>GST included in item prices:</span>
                <span>{formatINR(preview.totalTaxIncludedPaise)}</span>
              </div>
              <hr style={{ border: 0, borderTop: '1px solid #e2e8f0', width: '100%' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 800, color: '#b12704' }}>
                <span>{t('checkout.orderTotal')}:</span>
                <span>{formatINR(preview.totalPayablePaise)}</span>
              </div>

              {checkoutError && <div role="alert" style={{ color: '#cc0c39', fontSize: 12.5 }}>{checkoutError}</div>}

              <button
                type="button"
                className="cn-btn cn-btn-primary"
                style={{ width: '100%', marginTop: 8 }}
                disabled={!preview.canProceed || submitting}
                onClick={handleConfirmOrder}
              >
                {submitting ? 'Processing...' : t('checkout.placeOrder')}
              </button>

              <div style={{ fontSize: 11.5, color: '#565959', display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
                <ShieldCheck size={16} color="#007600" />
                <span>Transactional stock reservation & server-verified totals</span>
              </div>
            </div>
          ) : (
            <div style={{ color: '#cc0c39', fontSize: 13 }}>
              {previewQuery.error?.message || 'Unable to preview checkout.'} <Link to="/cart">Return to Cart</Link>
            </div>
          )}
        </aside>
      </div>

      {/* Clearly Labelled Local Payment Simulator / Razorpay Test Modal */}
      {createdOrder && gatewayOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Razorpay Test & Local Payment Simulator"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.72)', zIndex: 1450, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
        >
          <div className="cn-card" style={{ width: 'min(480px, 100%)' }}>
            <span className="cn-badge-deal" style={{ background: '#0f766e' }}>LOCAL SANDBOX PAYMENT SIMULATOR</span>
            <h2 style={{ margin: '10px 0 6px', fontSize: 20 }}>Complete Test Payment</h2>
            <p style={{ fontSize: 13, color: '#334155', marginTop: 0 }}>
              Order <strong>{createdOrder.orderNumber}</strong> · Gateway Order <code>{gatewayOrder.gatewayOrderId}</code><br />
              Amount Due: <strong>{formatINR(gatewayOrder.amountPaise)}</strong> ({paymentMethod})
            </p>
            <p style={{ fontSize: 12, color: '#565959' }}>
              No real card numbers, CVVs, or UPI PINs are collected. Choose a simulated gateway outcome below:
            </p>
            <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
              <button type="button" className="cn-btn cn-btn-primary" disabled={submitting} onClick={() => simulatePaymentOutcome('SUCCESS')}>
                <CheckCircle2 size={16} /> Simulate Payment Success (Capture & Confirm)
              </button>
              <button type="button" className="cn-btn cn-btn-secondary" disabled={submitting} onClick={() => simulatePaymentOutcome('PENDING')}>
                Simulate Pending Payment
              </button>
              <button type="button" className="cn-btn cn-btn-secondary" style={{ color: '#cc0c39' }} disabled={submitting} onClick={() => simulatePaymentOutcome('FAIL')}>
                Simulate Payment Failure (Release Stock Hold)
              </button>
              <button type="button" className="cn-btn cn-btn-secondary" disabled={submitting} onClick={() => simulatePaymentOutcome('CANCEL')}>
                Cancel Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
