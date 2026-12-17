import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { STORE_CONFIG, formatINR, formatISTDate } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';
import { ProductCard } from '../components/ProductCard.jsx';

export function MembershipPage() {
  const { user, refetchAuth, showToast } = useStorefront();
  const m = STORE_CONFIG.membership;

  async function joinPlan(plan) {
    await apiRequest('/membership/subscribe', { method: 'POST', body: { plan } });
    await refetchAuth();
    showToast(`Enrolled in ${m.name}!`, 'success');
  }

  async function cancelPlan() {
    await apiRequest('/membership/cancel', { method: 'POST' });
    await refetchAuth();
    showToast('Membership cancelled', 'info');
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card" style={{ background: 'linear-gradient(125deg, #131921, #007185)', color: '#fff', marginBottom: 16 }}>
        <h1 style={{ margin: '0 0 8px' }}>{m.name}</h1>
        <p style={{ margin: '0 0 10px', color: '#e2e8f0' }}>Fast FREE delivery across India, early Lightning Deals access & partner savings.</p>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
          {m.benefits.map((b) => <li key={b}>{b}</li>)}
        </ul>
      </div>

      {user && user.membershipTier !== 'NONE' && (
        <div className="cn-card" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <strong>Current Plan: {user.membershipTier}</strong> · Active until {formatISTDate(user.membershipExpiresAt)}
          </div>
          <button type="button" className="cn-btn cn-btn-secondary" onClick={cancelPlan}>Cancel Membership</button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        {[
          { code: 'PLUS_MONTHLY', label: 'Monthly Plan', price: m.monthlyPaise },
          { code: 'PLUS_QUARTERLY', label: 'Quarterly Plan', price: m.quarterlyPaise },
          { code: 'PLUS_ANNUAL', label: 'Annual Best Value', price: m.annualPaise }
        ].map((plan) => (
          <div key={plan.code} className="cn-card">
            <h2 style={{ marginTop: 0, fontSize: 17 }}>{plan.label}</h2>
            <div style={{ fontSize: 26, fontWeight: 800, marginBottom: 10 }}>{formatINR(plan.price)}</div>
            {user ? (
              <button type="button" className="cn-btn cn-btn-primary" onClick={() => joinPlan(plan.code)}>
                {user.membershipTier === plan.code ? 'Active Plan' : 'Activate Plan'}
              </button>
            ) : (
              <Link to="/login?next=/membership" className="cn-btn cn-btn-primary">Sign in to Join</Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SubscriptionsPage() {
  const { user, showToast } = useStorefront();
  const queryClient = useQueryClient();

  const subsQuery = useQuery({
    queryKey: ['buyer-subscriptions'],
    queryFn: () => apiRequest('/subscriptions'),
    enabled: Boolean(user)
  });

  if (!user) return <div className="cn-container" style={{ paddingTop: 24 }}><div className="cn-card"><Link to="/login?next=/subscriptions" className="cn-btn cn-btn-primary">Sign in to manage Subscribe & Save</Link></div></div>;

  async function patchSub(id, body) {
    await apiRequest(`/subscriptions/${id}`, { method: 'PATCH', body });
    queryClient.invalidateQueries({ queryKey: ['buyer-subscriptions'] });
    showToast('Subscription updated', 'success');
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Subscribe & Save · Recurring Deliveries</h1>
        <p style={{ color: '#565959', fontSize: 13 }}>Manage delivery cadence, skip an upcoming shipment, pause, or cancel anytime.</p>
        {(subsQuery.data?.subscriptions || []).length === 0 ? (
          <p>No active recurring deliveries. Browse <Link to="/grocery">Fresh Grocery</Link> to schedule essentials.</p>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {subsQuery.data.subscriptions.map((sub) => (
              <div key={sub.id} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 14, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <strong>{sub.offer.variant.product.title}</strong>
                  <div style={{ fontSize: 12.5, color: '#565959', marginTop: 3 }}>
                    Qty {sub.quantity} · Every {sub.frequencyDays} days · Next Delivery: <strong>{formatISTDate(sub.nextDeliveryDate)}</strong>
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>
                    Status: <strong>{sub.status}</strong> {sub.skipNext && <span className="cn-badge-deal" style={{ background: '#b45309', marginLeft: 6 }}>NEXT DELIVERY SKIPPED</span>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12 }} onClick={() => patchSub(sub.id, { skipNext: !sub.skipNext })}>
                    {sub.skipNext ? 'Unskip Next' : 'Skip Next Delivery'}
                  </button>
                  <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12 }} onClick={() => patchSub(sub.id, { status: sub.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED' })}>
                    {sub.status === 'PAUSED' ? 'Resume' : 'Pause'}
                  </button>
                  <button type="button" className="cn-btn cn-btn-secondary" style={{ fontSize: 12, color: '#cc0c39' }} onClick={() => patchSub(sub.id, { status: 'CANCELLED' })}>
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function GiftCardsPage() {
  const { user, refetchAuth, showToast } = useStorefront();
  const [code, setCode] = useState('');

  async function redeem(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/gift-cards/redeem', { method: 'POST', body: { code } });
      setCode('');
      await refetchAuth();
      showToast(`Credited ${formatINR(res.creditPaise)} to Store Credit!`, 'success');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card" style={{ maxWidth: 560 }}>
        <h1 style={{ marginTop: 0, fontSize: 22 }}>CartNest Gift Cards & Store Credit</h1>
        <p style={{ fontSize: 13, color: '#565959' }}>
          Current Balance: <strong>{user ? formatINR(user.storeCreditPaise) : 'Sign in to view'}</strong> · Demo Gift Card Code: <code>CNGIFT1000</code>
        </p>
        {user ? (
          <form onSubmit={redeem} style={{ display: 'flex', gap: 8 }}>
            <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Enter Gift Card Code" style={{ flex: 1, padding: 8 }} />
            <button type="submit" className="cn-btn cn-btn-primary">Redeem to Wallet</button>
          </form>
        ) : (
          <Link to="/login?next=/gift-cards" className="cn-btn cn-btn-primary">Sign in to Redeem</Link>
        )}
      </div>
    </div>
  );
}

export function BusinessPage() {
  const { user, showToast } = useStorefront();
  const queryClient = useQueryClient();
  const [gstin, setGstin] = useState(user?.businessGstin || '');
  const [bizName, setBizName] = useState(user?.businessName || '');

  const productsQuery = useQuery({
    queryKey: ['b2b-wholesale-products'],
    queryFn: () => apiRequest('/catalog/products?collection=wholesale')
  });

  const approvalsQuery = useQuery({
    queryKey: ['b2b-approvals'],
    queryFn: () => apiRequest('/business/approvals'),
    enabled: Boolean(user)
  });

  async function saveBizProfile(e) {
    e.preventDefault();
    await apiRequest('/account/profile', { method: 'PATCH', body: { isBusinessAccount: true, businessGstin: gstin, businessName: bizName } });
    showToast('Business GST profile saved', 'success');
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18, display: 'grid', gap: 16 }}>
      <div className="cn-card">
        <span className="cn-badge-deal" style={{ background: '#007185' }}>CARTNEST BUSINESS B2B</span>
        <h1 style={{ margin: '8px 0 6px', fontSize: 22 }}>GST Input Tax Credit & Bulk Wholesale Pricing</h1>
        {user && (
          <form onSubmit={saveBizProfile} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <input required value={bizName} onChange={(e) => setBizName(e.target.value)} placeholder="Company Legal Name" style={{ padding: 7 }} />
            <input required maxLength={15} value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder="15-char GSTIN" style={{ padding: 7 }} />
            <button type="submit" className="cn-btn cn-btn-primary">Save Business GST Profile</button>
          </form>
        )}
      </div>

      {user && (
        <div className="cn-card">
          <h2 style={{ marginTop: 0, fontSize: 17 }}>Purchase Approval Requests</h2>
          <button
            type="button"
            className="cn-btn cn-btn-secondary"
            onClick={async () => {
              await apiRequest('/business/approvals', {
                method: 'POST',
                body: { totalPaise: 6799000, itemsSnapshot: [{ title: 'AeroBook Pro 14 Bulk Procurement', qty: 1 }] }
              });
              queryClient.invalidateQueries({ queryKey: ['b2b-approvals'] });
              showToast('Approval request submitted to finance', 'success');
            }}
          >
            Submit Sample Bulk PO Approval
          </button>
          {(approvalsQuery.data?.approvals || []).map((a) => (
            <div key={a.id} style={{ marginTop: 8, fontSize: 13 }}>
              PO #{a.id.slice(-6)} · {formatINR(a.totalPaise)} · Status: <strong>{a.status}</strong>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {(productsQuery.data?.items || []).map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </div>
  );
}

export function GroceryPage() {
  const { pinCode } = useStorefront();
  const [slot, setSlot] = useState('Tomorrow 7:00 AM – 9:00 AM');
  const [pickupPoint, setPickupPoint] = useState('CartNest Fresh Hub · Electronic City');

  const query = useQuery({
    queryKey: ['grocery-store', pinCode],
    queryFn: () => apiRequest(`/catalog/products?department=grocery&pinCode=${encodeURIComponent(pinCode)}`)
  });

  return (
    <div className="cn-container" style={{ paddingTop: 18, display: 'grid', gap: 16 }}>
      <div className="cn-card" style={{ background: '#f0fdf4', borderColor: '#86efac' }}>
        <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>CartNest Fresh · Grocery & Gourmet (PIN {pinCode})</h1>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
          <label>
            Delivery Slot:
            <select value={slot} onChange={(e) => setSlot(e.target.value)} style={{ marginLeft: 6, padding: 5 }}>
              <option>Tomorrow 7:00 AM – 9:00 AM</option>
              <option>Tomorrow 11:00 AM – 1:00 PM</option>
              <option>Tomorrow 6:00 PM – 8:00 PM</option>
            </select>
          </label>
          <label>
            Or Pickup Locker:
            <select value={pickupPoint} onChange={(e) => setPickupPoint(e.target.value)} style={{ marginLeft: 6, padding: 5 }}>
              <option>CartNest Fresh Hub · Electronic City</option>
              <option>Metro Locker · Indiranagar</option>
              <option>Store Pickup · Koramangala 4th Block</option>
            </select>
          </label>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {(query.data?.items || []).map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </div>
  );
}

const SANDBOX_SERVICES = [
  { type: 'RECHARGE', label: 'Mobile Prepaid Recharge', sampleTitle: 'Jio / Airtel 28-Day Unlimited 5G Pack', pricePaise: 29900 },
  { type: 'BILL_PAY', label: 'Electricity & Broadband Bills', sampleTitle: 'BESCOM / MSEB Monthly Utility Bill', pricePaise: 145000 },
  { type: 'TRAVEL', label: 'Flights & Train Bookings', sampleTitle: 'BLR → BOM Morning Economy Fixture', pricePaise: 489900 },
  { type: 'EBOOK', label: 'CartNest Kindle-Style E-Books', sampleTitle: 'Indian Fintech Primer (Original Sample EPUB)', pricePaise: 19900 },
  { type: 'AUDIOBOOK', label: 'CartNest Audiobooks', sampleTitle: 'Stories of Monsoon Trains (Sample Chapter)', pricePaise: 14900 },
  { type: 'MUSIC', label: 'CartNest Music Streams', sampleTitle: 'Indie Classical Lo-Fi Mix (Original Demo Audio)', pricePaise: 0 },
  { type: 'VIDEO', label: 'CartNest MiniTV & Video', sampleTitle: 'Makers of Jaipur — Short Documentary', pricePaise: 0 }
];

export function ServicesPage() {
  const { type } = useParams();
  const { user, showToast } = useStorefront();
  const queryClient = useQueryClient();
  const activeType = (type || 'RECHARGE').toUpperCase();
  const activeSvc = SANDBOX_SERVICES.find((s) => s.type === activeType) || SANDBOX_SERVICES[0];
  const [inputRef, setInputRef] = useState('9876543210');

  const bookingsQuery = useQuery({
    queryKey: ['sandbox-bookings'],
    queryFn: () => apiRequest('/services/bookings'),
    enabled: Boolean(user)
  });

  async function bookSandbox() {
    if (!user) return showToast('Sign in to run a sandbox service transaction', 'warn');
    await apiRequest('/services/bookings', {
      method: 'POST',
      body: {
        serviceType: activeSvc.type,
        title: `${activeSvc.sampleTitle} (${inputRef})`,
        amountPaise: activeSvc.pricePaise,
        details: { customerRef: inputRef }
      }
    });
    queryClient.invalidateQueries({ queryKey: ['sandbox-bookings'] });
    showToast('Simulated sandbox transaction recorded!', 'success');
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18, display: 'grid', gap: 16 }}>
      <div className="cn-card">
        <span className="cn-badge-deal" style={{ background: '#0f766e' }}>SANDBOX DEMO SERVICES</span>
        <h1 style={{ margin: '8px 0 4px', fontSize: 22 }}>CartNest Pay, Travel & Digital Media</h1>
        <p style={{ margin: 0, fontSize: 12.5, color: '#565959' }}>
          All provider-dependent flows below use original sample fixtures and simulated transactions (not live telecom, airline, banking, or licensed streaming accounts).
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          {SANDBOX_SERVICES.map((s) => (
            <Link key={s.type} to={`/services/${s.type.toLowerCase()}`} className={`cn-btn ${s.type === activeSvc.type ? 'cn-btn-primary' : 'cn-btn-secondary'}`}>
              {s.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="cn-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>{activeSvc.label}</h2>
        <p style={{ fontSize: 13.5 }}>Fixture: <strong>{activeSvc.sampleTitle}</strong> · Fee: <strong>{activeSvc.pricePaise ? formatINR(activeSvc.pricePaise) : 'Free Preview'}</strong></p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input value={inputRef} onChange={(e) => setInputRef(e.target.value)} placeholder="Mobile / Consumer / Route ID" style={{ padding: 8, border: '1px solid #cbd5e1', borderRadius: 6 }} />
          <button type="button" className="cn-btn cn-btn-primary" onClick={bookSandbox}>Simulate {activeSvc.label}</button>
        </div>
      </div>

      {user && (
        <div className="cn-card">
          <h3 style={{ marginTop: 0 }}>Recent Sandbox Activity</h3>
          {(bookingsQuery.data?.bookings || []).map((b) => (
            <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #e2e8f0', fontSize: 13 }}>
              <span><strong>{b.referenceCode}</strong> · {b.title}</span>
              <span>{formatINR(b.amountPaise)} · <em>{b.status}</em></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
