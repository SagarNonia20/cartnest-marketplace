import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { registerUser } from '../api/api';

const RegisterPage = ({ onAuthSuccess, onShowMessage }) => {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('buyer');
  const [shopName, setShopName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (role === 'seller' && !shopName.trim()) {
      setError('Please enter your seller shop name.');
      return;
    }

    try {
      setSubmitting(true);
      const user = await registerUser({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        shopName: role === 'seller' ? shopName.trim() : ''
      });
      await onAuthSuccess(user);
      navigate(user.role === 'seller' ? '/seller' : '/products');
    } catch (err) {
      setError(err.message || 'Registration failed.');
      onShowMessage(err.message || 'Registration failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container auth-center">
      <form className="card-panel auth-card form-stack" onSubmit={handleSubmit}>
        <h1>Create Account</h1>
        <p className="muted-text">Register as a Buyer or Seller on CartNest.</p>

        {error && <span className="field-error">{error}</span>}

        <label className="form-field">
          <span>Account Type</span>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="buyer">Buyer (Shop &amp; Place Orders)</option>
            <option value="seller">Seller (Sell Products &amp; Fulfil Orders)</option>
          </select>
        </label>

        <label className="form-field">
          <span>Full Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sagar Kumar"
            required
          />
        </label>

        {role === 'seller' && (
          <label className="form-field">
            <span>Seller Shop Name</span>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="e.g. Bengal Craft Hub"
              required
            />
          </label>
        )}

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
          <span>Password (min 6 characters)</span>
          <input
            type="password"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Choose a password"
            required
          />
        </label>

        <button type="submit" className="btn btn-accent btn-full" disabled={submitting}>
          {submitting ? 'Creating Account...' : 'Create Account'}
        </button>

        <p className="muted-text" style={{ textAlign: 'center' }}>
          Already have an account?{' '}
          <Link to="/login" className="section-link">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
};

export default RegisterPage;
