import { Link, Navigate } from 'react-router-dom';

// Route guard that protects buyer-only and seller-only pages
const ProtectedRoute = ({ user, authReady, requiredRole, children }) => {
  if (!authReady) {
    return (
      <div className="container page-section">
        <div className="state-box">Checking your session...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return (
      <div className="container page-section">
        <div className="state-box">
          <h2>Access Restricted</h2>
          <p className="muted-text">
            You are signed in as a <strong>{user.role}</strong> ({user.email}). This page
            requires a <strong>{requiredRole}</strong> account.
          </p>
          <Link to={user.role === 'seller' ? '/seller' : '/products'} className="btn btn-primary">
            {user.role === 'seller' ? 'Go to Seller Portal' : 'Go to Storefront'}
          </Link>
        </div>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
