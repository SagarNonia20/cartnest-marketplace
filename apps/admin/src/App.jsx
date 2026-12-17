import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, LayoutDashboard, Store, PackageCheck, MapPin, History, LogOut } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { formatINR, formatISTDateTime, maskGSTIN, maskPAN } from '@cartnest/shared';
import { adminApi, setAdminCsrf } from './lib/api.js';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

function AdminLogin() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    setErr('');
    try {
      const res = await adminApi('/auth/admin/login', { method: 'POST', body: { identifier, password } });
      setAdminCsrf(res.csrfToken);
      queryClient.invalidateQueries({ queryKey: ['admin-auth'] });
      navigate('/');
    } catch (e2) {
      setErr(e2.message);
    }
  }

  return (
    <div style={{ maxWidth: 400, margin: '64px auto', padding: '0 14px' }}>
      <div className="ad-card">
        <h1 style={{ marginTop: 0, fontSize: 21 }}>CartNest Admin Console</h1>
        <p style={{ fontSize: 12.5, color: '#475569' }}>Restricted marketplace governance & KYC portal.</p>
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 10 }}>
          <input required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Admin Email" style={{ padding: 8 }} />
          <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" style={{ padding: 8 }} />
          {err && <div role="alert" style={{ color: '#dc2626', fontSize: 12.5 }}>{err}</div>}
          <button type="submit" className="ad-btn ad-btn-primary">Sign In as Admin</button>
        </form>
        <button
          type="button"
          className="ad-btn"
          style={{ width: '100%', marginTop: 12 }}
          onClick={() => { setIdentifier('admin@cartnest.in'); setPassword('Admin@123'); }}
        >
          Fill Demo Admin (admin@cartnest.in)
        </button>
      </div>
    </div>
  );
}

function OverviewPage() {
  const q = useQuery({ queryKey: ['admin-overview'], queryFn: () => adminApi('/admin/overview') });
  const m = q.data?.metrics || {};
  const chartData = [
    { name: 'GMV', amount: Math.round((m.gmvPaise || 0) / 100) },
    { name: 'Commissions', amount: Math.round((m.commissionsPaise || 0) / 100) },
    { name: 'Refunds', amount: Math.round((m.totalRefundedPaise || 0) / 100) },
    { name: 'Liabilities', amount: Math.round((m.outstandingLiabilitiesPaise || 0) / 100) }
  ];

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 22 }}>Marketplace Operations Overview</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
        <div className="ad-card"><div>Marketplace GMV</div><strong style={{ fontSize: 21 }}>{formatINR(m.gmvPaise || 0)}</strong></div>
        <div className="ad-card"><div>Platform Commissions</div><strong style={{ fontSize: 21 }}>{formatINR(m.commissionsPaise || 0)}</strong></div>
        <div className="ad-card"><div>Active / Pending Sellers</div><strong style={{ fontSize: 21 }}>{m.activeSellers || 0} / {m.pendingSellers || 0}</strong></div>
        <div className="ad-card"><div>Orders / Return Rate</div><strong style={{ fontSize: 21 }}>{m.ordersCount || 0} ({m.returnRatePct || 0}%)</strong></div>
        <div className="ad-card"><div>Seller Liabilities</div><strong style={{ fontSize: 21 }}>{formatINR(m.outstandingLiabilitiesPaise || 0)}</strong></div>
        <div className="ad-card"><div>Open Support Tickets</div><strong style={{ fontSize: 21 }}>{m.openTickets || 0}</strong></div>
      </div>

      <div className="ad-card" style={{ height: 280 }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Financial Summary (INR)</h2>
        <ResponsiveContainer width="100%" height="85%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
            <Bar dataKey="amount" fill="#4338ca" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function SellersModerationPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-sellers'], queryFn: () => adminApi('/admin/sellers') });
  const [reasonMap, setReasonMap] = useState({});

  async function decide(id, decision) {
    await adminApi(`/admin/sellers/${id}/review`, {
      method: 'POST',
      body: { decision, reason: reasonMap[id] || `Admin ${decision}` }
    });
    qc.invalidateQueries({ queryKey: ['admin-sellers'] });
    qc.invalidateQueries({ queryKey: ['admin-overview'] });
  }

  return (
    <div className="ad-card" style={{ overflowX: 'auto' }}>
      <h1 style={{ marginTop: 0, fontSize: 22 }}>Seller KYC Verification Queue</h1>
      <table className="ad-table">
        <thead><tr><th>Store & Owner</th><th>GSTIN / PAN</th><th>PIN</th><th>Status</th><th>Decision / Reason</th></tr></thead>
        <tbody>
          {(q.data?.sellers || []).map((s) => (
            <tr key={s.id}>
              <td><strong>{s.storeName}</strong><br /><span style={{ fontSize: 12, color: '#475569' }}>{s.legalName} ({s.ownerName})</span></td>
              <td><code>{maskGSTIN(s.gstin)}</code><br /><code>{maskPAN(s.pan)}</code></td>
              <td>{s.pickupPinCode}</td>
              <td><strong>{s.status}</strong></td>
              <td>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    placeholder="Reason (required on reject)"
                    value={reasonMap[s.id] || ''}
                    onChange={(e) => setReasonMap({ ...reasonMap, [s.id]: e.target.value })}
                    style={{ padding: 5, fontSize: 12 }}
                  />
                  <button type="button" className="ad-btn ad-btn-primary" onClick={() => decide(s.id, 'APPROVED')}>Approve</button>
                  <button type="button" className="ad-btn ad-btn-danger" onClick={() => decide(s.id, 'REJECTED')}>Reject</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CatalogueAndModerationPage() {
  const qc = useQueryClient();
  const catQ = useQuery({ queryKey: ['admin-catalogue'], queryFn: () => adminApi('/admin/catalogue') });
  const revQ = useQuery({ queryKey: ['admin-reviews'], queryFn: () => adminApi('/admin/reviews') });
  const retQ = useQuery({ queryKey: ['admin-returns'], queryFn: () => adminApi('/admin/returns') });

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="ad-card" style={{ overflowX: 'auto' }}>
        <h1 style={{ marginTop: 0, fontSize: 20 }}>Catalogue Approvals & Product Recalls</h1>
        <table className="ad-table">
          <thead><tr><th>Product</th><th>Brand / Dept</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {(catQ.data?.products || []).slice(0, 20).map((p) => (
              <tr key={p.id}>
                <td>{p.title}</td>
                <td>{p.brand?.name} · {p.department?.shortName}</td>
                <td><strong>{p.approvalStatus}</strong></td>
                <td style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="ad-btn ad-btn-primary" onClick={async () => { await adminApi(`/admin/catalogue/${p.id}/moderate`, { method: 'POST', body: { approvalStatus: 'APPROVED' } }); qc.invalidateQueries({ queryKey: ['admin-catalogue'] }); }}>Approve</button>
                  <button type="button" className="ad-btn ad-btn-danger" onClick={async () => { await adminApi(`/admin/catalogue/${p.id}/moderate`, { method: 'POST', body: { approvalStatus: 'RECALLED', recallNotice: 'Safety recall initiated by Admin' } }); qc.invalidateQueries({ queryKey: ['admin-catalogue'] }); }}>Recall</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ad-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Returns & Dispute Decisions</h2>
        {(retQ.data?.returns || []).map((r) => (
          <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #e2e8f0' }}>
            <span><strong>{r.returnNumber}</strong> · {r.orderItem?.productTitle} · {formatINR(r.refundAmountPaise)} · <strong>{r.status}</strong></span>
            {r.status !== 'REFUNDED' && (
              <button type="button" className="ad-btn ad-btn-primary" onClick={async () => { await adminApi(`/admin/returns/${r.id}/decide`, { method: 'POST', body: { decision: 'REFUND', note: 'Admin approved dispute refund' } }); qc.invalidateQueries({ queryKey: ['admin-returns'] }); }}>
                Force Refund
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="ad-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Review Moderation</h2>
        {(revQ.data?.reviews || []).slice(0, 12).map((rev) => (
          <div key={rev.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #e2e8f0', gap: 10 }}>
            <div><strong>{rev.title}</strong> ({rev.moderationStatus}) · Reported: {rev.reportedCount}<br /><span style={{ fontSize: 12 }}>{rev.body}</span></div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="ad-btn" onClick={async () => { await adminApi(`/admin/reviews/${rev.id}/moderate`, { method: 'POST', body: { moderationStatus: 'VISIBLE' } }); qc.invalidateQueries({ queryKey: ['admin-reviews'] }); }}>Approve</button>
              <button type="button" className="ad-btn ad-btn-danger" onClick={async () => { await adminApi(`/admin/reviews/${rev.id}/moderate`, { method: 'POST', body: { moderationStatus: 'HIDDEN', reason: 'Policy violation' } }); qc.invalidateQueries({ queryKey: ['admin-reviews'] }); }}>Hide</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LogisticsAndUsersPage() {
  const qc = useQueryClient();
  const zonesQ = useQuery({ queryKey: ['admin-zones'], queryFn: () => adminApi('/admin/shipping-zones') });
  const usersQ = useQuery({ queryKey: ['admin-users'], queryFn: () => adminApi('/admin/users') });
  const [zoneForm, setZoneForm] = useState({ pinPrefix: '', city: '', state: '', standardDays: 3, isServiceable: true });

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="ad-card">
        <h1 style={{ marginTop: 0, fontSize: 20 }}>Shipping Zones & PIN Coverage</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await adminApi('/admin/shipping-zones', { method: 'POST', body: { ...zoneForm, standardDays: Number(zoneForm.standardDays) } });
            setZoneForm({ pinPrefix: '', city: '', state: '', standardDays: 3, isServiceable: true });
            qc.invalidateQueries({ queryKey: ['admin-zones'] });
          }}
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
        >
          <input required maxLength={6} placeholder="PIN Prefix (e.g. 682)" value={zoneForm.pinPrefix} onChange={(e) => setZoneForm({ ...zoneForm, pinPrefix: e.target.value })} style={{ padding: 6 }} />
          <input required placeholder="City" value={zoneForm.city} onChange={(e) => setZoneForm({ ...zoneForm, city: e.target.value })} style={{ padding: 6 }} />
          <input required placeholder="State" value={zoneForm.state} onChange={(e) => setZoneForm({ ...zoneForm, state: e.target.value })} style={{ padding: 6 }} />
          <button type="submit" className="ad-btn ad-btn-primary">Upsert PIN Zone</button>
        </form>
        <table className="ad-table">
          <thead><tr><th>Prefix</th><th>City / State</th><th>Serviceable</th><th>COD</th><th>Std Days</th></tr></thead>
          <tbody>
            {(zonesQ.data?.zones || []).map((z) => (
              <tr key={z.id}><td>{z.pinPrefix}</td><td>{z.city}, {z.state}</td><td>{z.isServiceable ? 'Yes' : 'No'}</td><td>{z.codAvailable ? 'Yes' : 'No'}</td><td>{z.standardDays}d</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ad-card" style={{ overflowX: 'auto' }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Platform Users & Permissions</h2>
        <table className="ad-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Active</th><th>Action</th></tr></thead>
          <tbody>
            {(usersQ.data?.users || []).map((u) => (
              <tr key={u.id}>
                <td>{u.fullName}</td><td>{u.email}</td><td>{u.role}</td><td>{u.isActive ? 'Active' : 'Suspended'}</td>
                <td>
                  <button
                    type="button"
                    className="ad-btn"
                    onClick={async () => {
                      await adminApi(`/admin/users/${u.id}`, { method: 'PATCH', body: { isActive: !u.isActive, reason: 'Admin toggle' } });
                      qc.invalidateQueries({ queryKey: ['admin-users'] });
                    }}
                  >
                    {u.isActive ? 'Suspend' : 'Activate'}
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

function AuditLogsPage() {
  const q = useQuery({ queryKey: ['admin-audit'], queryFn: () => adminApi('/admin/audit-logs') });
  return (
    <div className="ad-card" style={{ overflowX: 'auto' }}>
      <h1 style={{ marginTop: 0, fontSize: 22 }}>Immutable Administrative Audit Log</h1>
      <table className="ad-table">
        <thead><tr><th>Timestamp (IST)</th><th>Actor</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead>
        <tbody>
          {(q.data?.logs || []).map((l) => (
            <tr key={l.id}>
              <td>{formatISTDateTime(l.createdAt)}</td>
              <td>{l.actor?.email || l.actorRole}</td>
              <td><strong>{l.action}</strong></td>
              <td>{l.targetType}:{l.targetId}</td>
              <td>{l.reason || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProtectedAdminLayout({ children }) {
  const navigate = useNavigate();
  const authQ = useQuery({
    queryKey: ['admin-auth'],
    queryFn: async () => {
      const res = await adminApi('/auth/admin/me');
      if (res.csrfToken) setAdminCsrf(res.csrfToken);
      return res;
    }
  });

  if (authQ.isLoading) return <div style={{ padding: 32 }}>Verifying Admin session...</div>;
  if (!authQ.data?.authenticated) return <Navigate to="/login" replace />;

  return (
    <div className="ad-shell">
      <aside className="ad-sidebar">
        <div style={{ padding: '6px 8px 14px', borderBottom: '1px solid #312e81', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldAlert size={20} color="#fbbf24" /> CartNest Admin
        </div>
        <NavLink to="/" end className={({ isActive }) => `ad-link ${isActive ? 'ad-link-active' : ''}`}><LayoutDashboard size={16} /> Overview</NavLink>
        <NavLink to="/sellers" className={({ isActive }) => `ad-link ${isActive ? 'ad-link-active' : ''}`}><Store size={16} /> Seller Verification</NavLink>
        <NavLink to="/moderation" className={({ isActive }) => `ad-link ${isActive ? 'ad-link-active' : ''}`}><PackageCheck size={16} /> Catalogue & Disputes</NavLink>
        <NavLink to="/logistics" className={({ isActive }) => `ad-link ${isActive ? 'ad-link-active' : ''}`}><MapPin size={16} /> Zones & Users</NavLink>
        <NavLink to="/audit" className={({ isActive }) => `ad-link ${isActive ? 'ad-link-active' : ''}`}><History size={16} /> Audit Logs</NavLink>
        <button
          type="button"
          className="ad-link"
          style={{ marginTop: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#fca5a5', textAlign: 'left' }}
          onClick={async () => {
            await adminApi('/auth/admin/logout', { method: 'POST' });
            queryClient.invalidateQueries({ queryKey: ['admin-auth'] });
            navigate('/login');
          }}
        >
          <LogOut size={16} /> Sign Out
        </button>
      </aside>
      <main className="ad-main">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AdminLogin />} />
          <Route path="/" element={<ProtectedAdminLayout><OverviewPage /></ProtectedAdminLayout>} />
          <Route path="/sellers" element={<ProtectedAdminLayout><SellersModerationPage /></ProtectedAdminLayout>} />
          <Route path="/moderation" element={<ProtectedAdminLayout><CatalogueAndModerationPage /></ProtectedAdminLayout>} />
          <Route path="/logistics" element={<ProtectedAdminLayout><LogisticsAndUsersPage /></ProtectedAdminLayout>} />
          <Route path="/audit" element={<ProtectedAdminLayout><AuditLogsPage /></ProtectedAdminLayout>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
