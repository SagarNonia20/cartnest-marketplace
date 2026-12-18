import { NavLink, Outlet } from 'react-router-dom';

// Module 2: Nested Seller Route Layout using React Router <Outlet />
const SellerLayout = ({ user }) => {
  return (
    <div className="container">
      <div className="seller-shell">
        <aside className="seller-sidebar">
          <div className="seller-shop-header">
            <span>Seller Central</span>
            <h3>{user.shopName || user.name}</h3>
            <p className="muted-text">{user.email}</p>
          </div>

          <nav className="seller-nav" aria-label="Seller navigation">
            <NavLink to="/seller" end className="seller-nav-link">
              Dashboard
            </NavLink>
            <NavLink to="/seller/products" className="seller-nav-link">
              My Products
            </NavLink>
            <NavLink to="/seller/orders" className="seller-nav-link">
              Seller Orders
            </NavLink>
          </nav>
        </aside>

        <section>
          <Outlet />
        </section>
      </div>
    </div>
  );
};

export default SellerLayout;
