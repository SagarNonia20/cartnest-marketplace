import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatINR, formatISTDateTime, STORE_CONFIG } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';

export function AccountPage() {
  const { user, refetchAuth, showToast } = useStorefront();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['account-profile-full'],
    queryFn: () => apiRequest('/account/profile'),
    enabled: Boolean(user)
  });

  const walletQuery = useQuery({
    queryKey: ['account-wallet'],
    queryFn: () => apiRequest('/account/wallet'),
    enabled: Boolean(user)
  });

  if (!user) {
    return (
      <div className="cn-container" style={{ paddingTop: 24 }}>
        <div className="cn-card" style={{ textAlign: 'center', padding: 32 }}>
          <h1>Your Account</h1>
          <Link to="/login?next=/account" className="cn-btn cn-btn-primary">Sign in to manage account</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18, display: 'grid', gap: 16 }}>
      <div className="cn-card">
        <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>Your Account · {user.fullName}</h1>
        <div style={{ fontSize: 13, color: '#565959' }}>
          Email: {user.email} · Default PIN: {user.deliveryPinCode} · Membership: <strong>{user.membershipTier}</strong> · Rewards: <strong>{user.rewardPoints} pts</strong>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
        <section className="cn-card">
          <h2 style={{ marginTop: 0, fontSize: 17 }}>CartNest Pay & Store Credit</h2>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#007600' }}>
            {formatINR(walletQuery.data?.storeCreditPaise ?? user.storeCreditPaise)}
          </div>
          <Link to="/gift-cards" className="cn-btn cn-btn-secondary" style={{ marginTop: 10, fontSize: 12 }}>
            Redeem Gift Card
          </Link>
          <div style={{ marginTop: 12, display: 'grid', gap: 6, fontSize: 12 }}>
            {(walletQuery.data?.transactions || []).slice(0, 5).map((tx) => (
              <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #e2e8f0', paddingTop: 5 }}>
                <span>{tx.reason}</span>
                <strong>{tx.deltaPaise >= 0 ? `+${formatINR(tx.deltaPaise)}` : formatINR(tx.deltaPaise)}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="cn-card">
          <h2 style={{ marginTop: 0, fontSize: 17 }}>Saved Indian Addresses</h2>
          <div style={{ display: 'grid', gap: 8 }}>
            {(profileQuery.data?.addresses || []).map((a) => (
              <div key={a.id} style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: 8, fontSize: 12.5 }}>
                <strong>{a.fullName}</strong> {a.isDefault && <span className="cn-badge-deal" style={{ background: '#007185' }}>Default</span>}
                <div>{a.line1}, {a.line2}, {a.city}, {a.state} - {a.pinCode}</div>
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: '#cc0c39', padding: 0, marginTop: 4, cursor: 'pointer', fontSize: 11.5 }}
                  onClick={async () => {
                    await apiRequest(`/account/addresses/${a.id}`, { method: 'DELETE' });
                    queryClient.invalidateQueries({ queryKey: ['account-profile-full'] });
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="cn-card">
          <h2 style={{ marginTop: 0, fontSize: 17 }}>Active Sessions & Notifications</h2>
          {(profileQuery.data?.sessions || []).map((s) => (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, borderBottom: '1px solid #e2e8f0', padding: '6px 0' }}>
              <span>{s.portal} · {formatISTDateTime(s.createdAt)}</span>
              <button
                type="button"
                style={{ background: 'none', border: 'none', color: '#cc0c39', cursor: 'pointer' }}
                onClick={async () => {
                  await apiRequest(`/account/sessions/${s.id}`, { method: 'DELETE' });
                  await refetchAuth();
                  queryClient.invalidateQueries({ queryKey: ['account-profile-full'] });
                  showToast('Session revoked', 'info');
                }}
              >
                Revoke
              </button>
            </div>
          ))}
          <div style={{ marginTop: 10 }}>
            <strong style={{ fontSize: 13 }}>Recent Alerts</strong>
            {(profileQuery.data?.notifications || []).slice(0, 4).map((n) => (
              <div key={n.id} style={{ fontSize: 12, color: '#334155', marginTop: 6 }}>
                <strong>{n.title}:</strong> {n.message}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function WishlistsPage() {
  const { shareSlug } = useParams();
  const { user, addToCart, showToast } = useStorefront();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [privacy, setPrivacy] = useState('PRIVATE');

  const sharedQuery = useQuery({
    queryKey: ['shared-wishlist', shareSlug],
    queryFn: () => apiRequest(`/wishlists/shared/${shareSlug}`),
    enabled: Boolean(shareSlug)
  });

  const listsQuery = useQuery({
    queryKey: ['buyer-wishlists'],
    queryFn: () => apiRequest('/wishlists'),
    enabled: Boolean(user) && !shareSlug
  });

  if (shareSlug) {
    const wl = sharedQuery.data?.wishlist;
    return (
      <div className="cn-container" style={{ paddingTop: 18 }}>
        <div className="cn-card">
          <h1 style={{ marginTop: 0 }}>{wl ? `${wl.name} (${wl.privacy} List)` : 'Shared List'}</h1>
          {(wl?.items || []).map((item) => (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #e2e8f0' }}>
              <Link to={`/product/${item.product.slug}`}>{item.product.title}</Link>
              <span>{item.product.variants?.[0]?.offers?.[0] ? formatINR(item.product.variants[0].offers[0].pricePaise) : ''}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!user) return <div className="cn-container" style={{ paddingTop: 24 }}><div className="cn-card"><Link to="/login?next=/wishlists" className="cn-btn cn-btn-primary">Sign in to view Wish Lists</Link></div></div>;

  async function createList(e) {
    e.preventDefault();
    if (!name.trim()) return;
    await apiRequest('/wishlists', { method: 'POST', body: { name, privacy } });
    setName('');
    queryClient.invalidateQueries({ queryKey: ['buyer-wishlists'] });
    showToast('Wish List created', 'success');
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18, display: 'grid', gap: 16 }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Your Named Wish Lists & Privacy Controls</h1>
        <form onSubmit={createList} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="New list name (e.g. Diwali Gifts)" style={{ padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }} />
          <select value={privacy} onChange={(e) => setPrivacy(e.target.value)} style={{ padding: 7, borderRadius: 6 }}>
            <option value="PRIVATE">Private</option>
            <option value="SHARED">Shared Link</option>
            <option value="PUBLIC">Public</option>
          </select>
          <button type="submit" className="cn-btn cn-btn-primary">Create List</button>
        </form>
      </div>

      {(listsQuery.data?.wishlists || []).map((wl) => (
        <section key={wl.id} className="cn-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div>
              <strong style={{ fontSize: 17 }}>{wl.name}</strong>{' '}
              <span className="cn-badge-deal" style={{ background: '#007185' }}>{wl.privacy}</span>
            </div>
            {wl.shareSlug && (
              <Link to={`/wishlists/shared/${wl.shareSlug}`} style={{ fontSize: 12 }}>Share URL</Link>
            )}
          </div>
          {wl.items.length === 0 ? (
            <p style={{ color: '#565959', margin: 0 }}>No items in this list yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {wl.items.map((wi) => {
                const offer = wi.product.variants?.[0]?.offers?.[0];
                return (
                  <div key={wi.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
                    <Link to={`/product/${wi.product.slug}`} style={{ fontWeight: 600 }}>{wi.product.title}</Link>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {offer && (
                        <button type="button" className="cn-btn cn-btn-primary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => addToCart({ offerId: offer.id, quantity: 1 })}>
                          Add to Cart ({formatINR(offer.pricePaise)})
                        </button>
                      )}
                      <button
                        type="button"
                        className="cn-btn cn-btn-secondary"
                        style={{ fontSize: 12, padding: '4px 10px' }}
                        onClick={async () => {
                          await apiRequest(`/wishlists/${wl.id}/items/${wi.id}`, { method: 'DELETE' });
                          queryClient.invalidateQueries({ queryKey: ['buyer-wishlists'] });
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

export function SupportPage() {
  const { user, showToast } = useStorefront();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ category: 'Order & Delivery', subject: '', message: '' });

  const ticketsQuery = useQuery({
    queryKey: ['buyer-tickets'],
    queryFn: () => apiRequest('/tickets'),
    enabled: Boolean(user)
  });

  async function submitTicket(e) {
    e.preventDefault();
    await apiRequest('/tickets', { method: 'POST', body: form });
    setForm({ category: 'Order & Delivery', subject: '', message: '' });
    queryClient.invalidateQueries({ queryKey: ['buyer-tickets'] });
    showToast('Support ticket opened', 'success');
  }

  return (
    <div className="cn-container" style={{ paddingTop: 18, display: 'grid', gap: 16 }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>CartNest Customer Service & Dispute Center</h1>
        <p style={{ color: '#565959', fontSize: 13 }}>
          24×7 Toll-Free: {STORE_CONFIG.supportPhone} · Grievance Officer: {STORE_CONFIG.grievanceEmail}
        </p>

        {!user ? (
          <Link to="/login?next=/support" className="cn-btn cn-btn-primary">Sign in to open or track support tickets</Link>
        ) : (
          <form onSubmit={submitTicket} style={{ display: 'grid', gap: 8, maxWidth: 520 }}>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={{ padding: 7 }}>
              <option>Order & Delivery</option>
              <option>Refund & Return Dispute</option>
              <option>Payment Reconciliation</option>
              <option>Product Safety Concern</option>
            </select>
            <input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Subject" style={{ padding: 7 }} />
            <textarea required rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Describe how we can help..." style={{ padding: 7 }} />
            <button type="submit" className="cn-btn cn-btn-primary" style={{ justifySelf: 'start' }}>Open Ticket</button>
          </form>
        )}
      </div>

      {user && (ticketsQuery.data?.tickets || []).map((t) => (
        <div key={t.id} className="cn-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>#{t.ticketNumber} · {t.subject}</strong>
            <span className="cn-badge-deal" style={{ background: t.status === 'ESCALATED' ? '#cc0c39' : '#007185' }}>{t.status}</span>
          </div>
          <div style={{ fontSize: 12.5, color: '#565959', marginTop: 4 }}>{t.category}</div>
          {(t.messages || []).map((m, idx) => (
            <div key={idx} style={{ marginTop: 8, padding: 8, background: '#f8fafc', borderRadius: 6, fontSize: 13 }}>
              <strong>{m.senderRole}:</strong> {m.body}
            </div>
          ))}
          {t.status !== 'ESCALATED' && t.status !== 'RESOLVED' && (
            <button
              type="button"
              className="cn-btn cn-btn-secondary"
              style={{ marginTop: 10, fontSize: 12 }}
              onClick={async () => {
                await apiRequest(`/tickets/${t.id}/escalate`, { method: 'POST', body: { reason: 'Buyer requested marketplace escalation' } });
                queryClient.invalidateQueries({ queryKey: ['buyer-tickets'] });
                showToast('Ticket escalated to CartNest Dispute Team', 'info');
              }}
            >
              Escalate to Marketplace Dispute Team
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
