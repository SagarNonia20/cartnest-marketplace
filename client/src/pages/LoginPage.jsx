import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { loginUser } from '../api/api';

const LoginPage = ({ onAuthSuccess, onShowMessage }) => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fillDemo = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }

    try {
      setSubmitting(true);
      const user = await loginUser(email.trim(), password);
      await onAuthSuccess(user);
      navigate(user.role === 'seller' ? '/seller' : '/products');
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
      onShowMessage(err.message || 'Login failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container auth-center">
      <form className="card-panel auth-card form-stack" onSubmit={handleSubmit}>
        <h1>Sign In to CartNest</h1>
        <p className="muted-text">
          Log in as a Buyer to shop &amp; checkout, or as a Seller to manage inventory &amp; orders.
        </p>

        <div className="demo-accounts-box">
          <strong>Quick-Fill Demo Accounts (Seeded in MySQL):</strong>
          <div className="demo-btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => fillDemo('buyer@cartnest.in', 'Buyer@123')}
            >
              Demo Buyer
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => fillDemo('seller1@cartnest.in', 'Seller@123')}
            >
              Seller A (Dakshin)
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => fillDemo('seller2@cartnest.in', 'Seller@123')}
            >
              Seller B (Sahyadri)
            </button>
          </div>
          <span className="muted-text">
            Buyer: buyer@cartnest.in / Buyer@123 • Sellers: seller1@cartnest.in or
            seller2@cartnest.in / Seller@123
          </span>
        </div>

        {error && <span className="field-error">{error}</span>}

        <label className="form-field">
          <span>Email Address</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>

        <label className="form-field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            required
          />
        </label>

        <button type="submit" className="btn btn-accent btn-full" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>

        <p className="muted-text" style={{ textAlign: 'center' }}>
          New to CartNest?{' '}
          <Link to="/register" className="section-link">
            Create an account
          </Link>
        </p>
      </form>
    </div>
  );
};

export default LoginPage;
