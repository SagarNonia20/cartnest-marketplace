import { useRef } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { CATEGORIES, STORE_NAME } from '../utils/format';

// Module 3: Demonstrates useRef on the header search bar + React Router NavLink
const Navbar = ({ user, cartCount, onSearch, onLogout }) => {
  const searchInputRef = useRef(null);
  const navigate = useNavigate();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const keyword = searchInputRef.current ? searchInputRef.current.value.trim() : '';
    onSearch(keyword);
    navigate('/products');
  };

  const handleBrandClick = () => {
    if (searchInputRef.current) {
      searchInputRef.current.value = '';
    }
    onSearch('');
  };

  return (
    <header className="site-header">
      <div className="container">
        <div className="header-row">
          <Link to="/" className="brand-logo" onClick={handleBrandClick}>
            <span>{STORE_NAME}</span>
            <span className="brand-badge">India</span>
          </Link>

          {/* Module 3: Uncontrolled search input using useRef */}
          <form className="header-search" onSubmit={handleSearchSubmit}>
            <input
              ref={searchInputRef}
              type="search"
              placeholder="Search phones, kurtas, kitchen, books..."
              aria-label="Search products"
            />
            <button type="submit">Search</button>
          </form>

          <nav className="header-nav" aria-label="Main navigation">
            <NavLink to="/products" className="nav-item">
              Browse
            </NavLink>

            {(!user || user.role === 'buyer') && (
              <NavLink to="/orders" className="nav-item">
                My Orders
              </NavLink>
            )}

            {user?.role === 'seller' && (
              <NavLink to="/seller" className="nav-item seller-pill">
                Seller Portal
              </NavLink>
            )}

            {user ? (
              <>
                <span className="user-pill">
                  {user.name} ({user.role})
                </span>
                <button type="button" className="logout-btn" onClick={onLogout}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="nav-item">
                  Login
                </NavLink>
                <NavLink to="/register" className="nav-item">
                  Register
                </NavLink>
              </>
            )}

            {(!user || user.role === 'buyer') && (
              <Link to="/cart" className="cart-link">
                <span>Cart</span>
                <span className="cart-badge">{cartCount}</span>
              </Link>
            )}
          </nav>
        </div>
      </div>

      <div className="category-strip">
        <div className="container">
          <div className="category-links">
            {CATEGORIES.map((category) => (
              <NavLink
                key={category}
                to={
                  category === 'All'
                    ? '/products'
                    : `/products?category=${encodeURIComponent(category)}`
                }
                className="cat-link"
                onClick={() => {
                  if (searchInputRef.current) searchInputRef.current.value = '';
                  onSearch('');
                }}
              >
                {category === 'All' ? 'All Products' : category}
              </NavLink>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
