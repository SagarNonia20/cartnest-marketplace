import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { formatISTDateTime } from '@cartnest/shared';
import { apiRequest } from '../lib/api.js';
import { useStorefront } from '../context/StorefrontContext.jsx';

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or 10-digit mobile number'),
  password: z.string().min(1, 'Password is required')
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email required'),
  phone: z.string().trim().optional(),
  password: z.string().min(6, 'Password must be at least 6 characters')
});

export function BuyerLoginPage() {
  const { refetchAuth, refetchCart, showToast } = useStorefront();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverErr, setServerErr] = useState('');
  const redirectTo = new URLSearchParams(location.search).get('next') || '/';

  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema)
  });

  async function onSubmit(values) {
    setServerErr('');
    try {
      await apiRequest('/auth/buyer/login', { method: 'POST', body: values });
      await Promise.all([refetchAuth(), refetchCart()]);
      showToast('Signed in to CartNest', 'success');
      navigate(redirectTo);
    } catch (err) {
      setServerErr(err.message);
    }
  }

  return (
    <div style={{ maxWidth: 400, margin: '28px auto', padding: '0 12px' }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Sign in to CartNest</h1>
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'grid', gap: 12 }}>
          <div>
            <label htmlFor="login-id" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
              Email or Indian Mobile Number
            </label>
            <input id="login-id" type="text" {...register('identifier')} style={{ width: '100%', padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
            {errors.identifier && <div style={{ color: '#cc0c39', fontSize: 12 }}>{errors.identifier.message}</div>}
          </div>

          <div>
            <label htmlFor="login-pw" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
              Password
            </label>
            <input id="login-pw" type="password" {...register('password')} style={{ width: '100%', padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
            {errors.password && <div style={{ color: '#cc0c39', fontSize: 12 }}>{errors.password.message}</div>}
          </div>

          {serverErr && <div role="alert" style={{ color: '#cc0c39', fontSize: 13 }}>{serverErr}</div>}

          <button type="submit" className="cn-btn cn-btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
          <Link to="/forgot-password">Forgot password?</Link>
          <Link to="/register">Create CartNest account</Link>
        </div>

        <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #e2e8f0', fontSize: 12 }}>
          <div style={{ color: '#565959', marginBottom: 6 }}>Demo Buyer Quick-Fill:</div>
          <button
            type="button"
            className="cn-btn cn-btn-secondary"
            style={{ width: '100%', fontSize: 12 }}
            onClick={() => {
              setValue('identifier', 'buyer@cartnest.in');
              setValue('password', 'Buyer@123');
            }}
          >
            Fill Demo Buyer (buyer@cartnest.in)
          </button>
        </div>
      </div>
    </div>
  );
}

export function BuyerRegisterPage() {
  const { refetchAuth, refetchCart, showToast } = useStorefront();
  const navigate = useNavigate();
  const [step, setStep] = useState('form');
  const [emailSentTo, setEmailSentTo] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [err, setErr] = useState('');

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema)
  });

  async function onSubmit(values) {
    setErr('');
    try {
      const res = await apiRequest('/auth/buyer/register', { method: 'POST', body: values });
      setEmailSentTo(values.email);
      setDevOtpHint(res.devOtp || '');
      await Promise.all([refetchAuth(), refetchCart()]);
      setStep('otp');
    } catch (e) {
      setErr(e.message);
    }
  }

  async function verifyOtp(e) {
    e.preventDefault();
    setErr('');
    try {
      await apiRequest('/auth/buyer/verify-otp', {
        method: 'POST',
        body: { identifier: emailSentTo, purpose: 'SIGNUP', code: otpCode }
      });
      await refetchAuth();
      showToast('Account verified & signed in!', 'success');
      navigate('/');
    } catch (e) {
      setErr(e.message);
    }
  }

  return (
    <div style={{ maxWidth: 420, margin: '28px auto', padding: '0 12px' }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>{step === 'form' ? 'Create Account' : 'Verify Your Email'}</h1>
        {step === 'form' ? (
          <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'grid', gap: 11 }}>
            <div>
              <label htmlFor="reg-name" style={{ display: 'block', fontSize: 13, fontWeight: 700 }}>Full Name</label>
              <input id="reg-name" type="text" {...register('fullName')} style={{ width: '100%', padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
              {errors.fullName && <div style={{ color: '#cc0c39', fontSize: 12 }}>{errors.fullName.message}</div>}
            </div>
            <div>
              <label htmlFor="reg-email" style={{ display: 'block', fontSize: 13, fontWeight: 700 }}>Email</label>
              <input id="reg-email" type="email" {...register('email')} style={{ width: '100%', padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
              {errors.email && <div style={{ color: '#cc0c39', fontSize: 12 }}>{errors.email.message}</div>}
            </div>
            <div>
              <label htmlFor="reg-phone" style={{ display: 'block', fontSize: 13, fontWeight: 700 }}>Mobile Number (+91)</label>
              <input id="reg-phone" type="text" placeholder="9876543210" {...register('phone')} style={{ width: '100%', padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
            </div>
            <div>
              <label htmlFor="reg-pw" style={{ display: 'block', fontSize: 13, fontWeight: 700 }}>Password</label>
              <input id="reg-pw" type="password" {...register('password')} style={{ width: '100%', padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
              {errors.password && <div style={{ color: '#cc0c39', fontSize: 12 }}>{errors.password.message}</div>}
            </div>
            {err && <div role="alert" style={{ color: '#cc0c39', fontSize: 13 }}>{err}</div>}
            <button type="submit" className="cn-btn cn-btn-primary" disabled={isSubmitting}>Continue</button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} style={{ display: 'grid', gap: 12 }}>
            <p style={{ fontSize: 13 }}>Enter the 6-digit verification code sent to <strong>{emailSentTo}</strong>.</p>
            {devOtpHint && (
              <div style={{ background: '#f0fdfa', border: '1px solid #0d9488', padding: 8, borderRadius: 6, fontSize: 12 }}>
                Dev OTP Inbox Code: <strong>{devOtpHint}</strong> (<Link to="/dev/inbox" target="_blank">Open Dev Inbox</Link>)
              </div>
            )}
            <input
              type="text"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="6-digit OTP"
              style={{ padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }}
            />
            {err && <div role="alert" style={{ color: '#cc0c39', fontSize: 13 }}>{err}</div>}
            <button type="submit" className="cn-btn cn-btn-primary">Verify & Finish</button>
          </form>
        )}
        <div style={{ marginTop: 12, fontSize: 12.5 }}>
          Already have an account? <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { showToast } = useStorefront();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [requested, setRequested] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [err, setErr] = useState('');

  async function requestCode(e) {
    e.preventDefault();
    setErr('');
    const res = await apiRequest('/auth/buyer/forgot-password', { method: 'POST', body: { email } });
    setDevOtp(res.devOtp || '');
    setRequested(true);
  }

  async function resetPw(e) {
    e.preventDefault();
    setErr('');
    try {
      await apiRequest('/auth/buyer/reset-password', { method: 'POST', body: { email, code, newPassword } });
      showToast('Password reset successful. Sign in now.', 'success');
      navigate('/login');
    } catch (e2) {
      setErr(e2.message);
    }
  }

  return (
    <div style={{ maxWidth: 420, margin: '28px auto', padding: '0 12px' }}>
      <div className="cn-card">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Password Assistance</h1>
        {!requested ? (
          <form onSubmit={requestCode} style={{ display: 'grid', gap: 10 }}>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Registered email address" style={{ padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
            <button type="submit" className="cn-btn cn-btn-primary">Send Verification OTP</button>
          </form>
        ) : (
          <form onSubmit={resetPw} style={{ display: 'grid', gap: 10 }}>
            {devOtp && <div style={{ fontSize: 12, background: '#f0fdfa', padding: 8, borderRadius: 6 }}>Dev OTP: <strong>{devOtp}</strong></div>}
            <input type="text" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit OTP" style={{ padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
            <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 6 chars)" style={{ padding: '8px 10px', border: '1px solid #94a3b8', borderRadius: 6 }} />
            {err && <div style={{ color: '#cc0c39', fontSize: 12 }}>{err}</div>}
            <button type="submit" className="cn-btn cn-btn-primary">Reset Password</button>
          </form>
        )}
      </div>
    </div>
  );
}

export function DevInboxPage() {
  const { data, refetch, isLoading } = useQuery({
    queryKey: ['dev-inbox'],
    queryFn: () => apiRequest('/dev/inbox')
  });

  return (
    <div className="cn-container" style={{ paddingTop: 18 }}>
      <div className="cn-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20 }}>Development Email & OTP Inbox</h1>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#565959' }}>
              Local development-only inbox capturing OTP codes and transactional email notifications (disabled in production).
            </p>
          </div>
          <button type="button" className="cn-btn cn-btn-secondary" onClick={() => refetch()}>Refresh</button>
        </div>
        {isLoading ? (
          <p>Loading messages...</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {(data?.messages || []).map((m) => (
              <div key={m.id} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#565959' }}>
                  <span>To: <strong>{m.recipient}</strong> · [{m.channel}]</span>
                  <span>{formatISTDateTime(m.createdAt)}</span>
                </div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>{m.subject}</div>
                <div style={{ fontSize: 13, marginTop: 4 }}>{m.body}</div>
                {m.otpCode && <div style={{ marginTop: 6, fontSize: 13, color: '#007600', fontWeight: 700 }}>OTP: {m.otpCode}</div>}
              </div>
            ))}
            {(!data?.messages || data.messages.length === 0) && <p>No messages recorded yet.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
