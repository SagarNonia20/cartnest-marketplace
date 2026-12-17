import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Store, Shield, TrendingUp, Package, Truck, IndianRupee } from 'lucide-react';
import { sellerApi } from '../lib/api.js';
import { useSeller } from '../context/SellerContext.jsx';

export function SellerLandingPage() {
  const { user } = useSeller();
  return (
    <div style={{ minHeight: '100vh', background: '#ffffff' }}>
      <header style={{ background: '#0f172a', color: '#fff', padding: '12px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Store size={24} color="#ff9900" />
          <strong style={{ fontSize: 19 }}>CartNest Seller Central</strong>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <a href="http://localhost:5173" style={{ color: '#cbd5e1', fontSize: 13 }}>Buyer Storefront</a>
          {user ? (
            <Link to="/dashboard" className="sc-btn sc-btn-primary">Go to Dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="sc-btn sc-btn-secondary">Seller Login</Link>
              <Link to="/register" className="sc-btn sc-btn-primary">Start Selling</Link>
            </>
          )}
        </div>
      </header>

      <section style={{ maxWidth: 1140, margin: '0 auto', padding: '44px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 28, alignItems: 'center' }}>
        <div>
          <span style={{ background: '#fef3c7', color: '#92400e', padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700 }}>
            SELL TO CUSTOMERS ACROSS INDIA
          </span>
          <h1 style={{ fontSize: 36, lineHeight: 1.15, margin: '14px 0 12px' }}>
            Grow Your Indian Brand on CartNest Seller Central
          </h1>
          <p style={{ color: '#475569', fontSize: 15, lineHeight: 1.6 }}>
            Onboard in minutes with GSTIN, PAN, and bank details. List against shared catalogue products or launch new multi-variant listings, manage inventory across warehouses, ship via CartNest Logistics or self-ship, and track every paisa in your GST settlement ledger.
          </p>
          <div style={{ display: 'flex', gap: 12, marginTop: 20, flexWrap: 'wrap' }}>
            <Link to="/register" className="sc-btn sc-btn-primary" style={{ padding: '12px 22px', fontSize: 15 }}>Start Selling on CartNest</Link>
            <Link to="/login" className="sc-btn sc-btn-secondary" style={{ padding: '12px 22px', fontSize: 15 }}>Sign in to Merchant Console</Link>
          </div>
        </div>

        <div className="sc-card" style={{ background: '#f8fafc', padding: 24 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>7-Step Merchant Onboarding Checklist</h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10, fontSize: 13.5 }}>
            {[
              '1. Contact Details & OTP Verification (Dev Inbox ready)',
              '2. Business Legal Name, GSTIN & 10-character PAN',
              '3. Pickup & Return Warehouse PIN Address',
              '4. Payout Bank Account & IFSC Setup',
              '5. Admin KYC Approval (Pending → Approved)',
              '6. Match Shared Catalogue or Publish Multi-Variant SKU',
              '7. Fulfil Orders, Track Account Health & Receive Settlements'
            ].map((step) => (
              <li key={step} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <CheckCircle2 size={16} color="#059669" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section style={{ background: '#f8fafc', padding: '36px 20px', borderTop: '1px solid #e2e8f0' }}>
        <div style={{ maxWidth: 1140, margin: '0 auto' }}>
          <h2 style={{ marginTop: 0 }}>Built-In Seller Central Modules</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            {[
              { icon: Package, title: 'Catalogue & Bulk CSV', desc: 'Variant SKUs, GST slabs, draft/published states, row-validated CSV import' },
              { icon: TrendingUp, title: 'Analytics & Buy Box', desc: 'Recharts revenue trends, conversion rate & featured-offer share' },
              { icon: Truck, title: 'Multi-Mode Fulfilment', desc: 'Marketplace Logistics, Carrier Pickup, Self-Ship, Packing Slips & Labels' },
              { icon: IndianRupee, title: 'Order-Line Settlements', desc: 'Gross sales, promo allocations, 8% commission, refunds & payouts' },
              { icon: Shield, title: 'Account Health & KYC', desc: 'GSTIN/PAN compliance, review replies, buyer tickets & warnings' }
            ].map((m) => (
              <div key={m.title} className="sc-card">
                <m.icon size={22} color="#007185" />
                <h3 style={{ margin: '10px 0 4px', fontSize: 15 }}>{m.title}</h3>
                <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function SellerLoginPage() {
  const { refetchAuth, showToast } = useSeller();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    setErr('');
    try {
      await sellerApi('/auth/seller/login', { method: 'POST', body: { identifier, password } });
      await refetchAuth();
      showToast('Signed in to Seller Central');
      navigate('/dashboard');
    } catch (e2) {
      setErr(e2.message);
    }
  }

  return (
    <div style={{ maxWidth: 420, margin: '40px auto', padding: '0 14px' }}>
      <div className="sc-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Seller Central Login</h1>
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 10 }}>
          <input required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Seller Email or Mobile" style={{ padding: 8, border: '1px solid #cbd5e1', borderRadius: 6 }} />
          <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" style={{ padding: 8, border: '1px solid #cbd5e1', borderRadius: 6 }} />
          {err && <div role="alert" style={{ color: '#b91c1c', fontSize: 12.5 }}>{err}</div>}
          <button type="submit" className="sc-btn sc-btn-primary">Sign In</button>
        </form>
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0', display: 'grid', gap: 6 }}>
          <button type="button" className="sc-btn sc-btn-secondary" onClick={() => { setIdentifier('seller1@cartnest.in'); setPassword('Seller@123'); }}>
            Demo Seller 1 (Dakshin Tech Retail)
          </button>
          <button type="button" className="sc-btn sc-btn-secondary" onClick={() => { setIdentifier('seller2@cartnest.in'); setPassword('Seller@123'); }}>
            Demo Seller 2 (Sahyadri Electronics)
          </button>
        </div>
        <div style={{ marginTop: 12, fontSize: 13 }}>
          New merchant? <Link to="/register">Register your seller store</Link>
        </div>
      </div>
    </div>
  );
}

export function SellerRegisterPage() {
  const { refetchAuth, showToast } = useSeller();
  const navigate = useNavigate();
  const [err, setErr] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    storeName: '',
    legalName: '',
    gstin: '29AABCT1234E1Z5',
    pan: 'AABCT1234E',
    pickupPinCode: '560100',
    pickupAddress: '',
    returnAddress: '',
    bankAccountName: '',
    bankAccountNumber: '',
    ifscCode: 'HDFC0000142'
  });

  async function onSubmit(e) {
    e.preventDefault();
    setErr('');
    try {
      await sellerApi('/auth/seller/register', {
        method: 'POST',
        body: {
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          password: form.password,
          kyc: {
            storeName: form.storeName,
            legalName: form.legalName || form.storeName,
            ownerName: form.fullName,
            supportEmail: form.email,
            supportPhone: form.phone,
            gstin: form.gstin,
            pan: form.pan,
            pickupPinCode: form.pickupPinCode,
            pickupAddress: form.pickupAddress,
            returnAddress: form.returnAddress || form.pickupAddress,
            bankAccountName: form.bankAccountName || form.fullName,
            bankAccountNumber: form.bankAccountNumber,
            ifscCode: form.ifscCode
          }
        }
      });
      await refetchAuth();
      showToast('Seller application submitted! Pending admin approval.');
      navigate('/onboarding');
    } catch (e2) {
      setErr(e2.message);
    }
  }

  return (
    <div style={{ maxWidth: 640, margin: '28px auto', padding: '0 14px' }}>
      <div className="sc-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Register as a CartNest Seller</h1>
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <input required placeholder="Owner Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} style={{ padding: 8 }} />
          <input required type="email" placeholder="Business Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ padding: 8 }} />
          <input required placeholder="10-digit Indian Mobile" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={{ padding: 8 }} />
          <input required type="password" minLength={6} placeholder="Password (min 6)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} style={{ padding: 8 }} />
          <input required placeholder="Store Display Name" value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} style={{ padding: 8 }} />
          <input required placeholder="Registered Legal Name" value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} style={{ padding: 8 }} />
          <input required maxLength={15} placeholder="15-char GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} style={{ padding: 8 }} />
          <input required maxLength={10} placeholder="10-char PAN" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} style={{ padding: 8 }} />
          <input required maxLength={6} placeholder="Pickup 6-digit PIN" value={form.pickupPinCode} onChange={(e) => setForm({ ...form, pickupPinCode: e.target.value })} style={{ padding: 8 }} />
          <input required placeholder="IFSC Code (e.g. HDFC0000142)" value={form.ifscCode} onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })} style={{ padding: 8 }} />
          <input required placeholder="Pickup Address" value={form.pickupAddress} onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })} style={{ gridColumn: 'span 2', padding: 8 }} />
          <input required placeholder="Return Address" value={form.returnAddress} onChange={(e) => setForm({ ...form, returnAddress: e.target.value })} style={{ gridColumn: 'span 2', padding: 8 }} />
          <input required placeholder="Bank Account Holder Name" value={form.bankAccountName} onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })} style={{ padding: 8 }} />
          <input required placeholder="Bank Account Number" value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })} style={{ padding: 8 }} />
          {err && <div role="alert" style={{ gridColumn: 'span 2', color: '#b91c1c', fontSize: 13 }}>{err}</div>}
          <button type="submit" className="sc-btn sc-btn-primary" style={{ gridColumn: 'span 2' }}>Submit Application for KYC Review</button>
        </form>
      </div>
    </div>
  );
}
