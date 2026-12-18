import { Link } from 'react-router-dom';

const Footer = () => {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <h4>CartNest India</h4>
          <p className="muted-text" style={{ color: '#cbd5e1' }}>
            Multi-seller Indian e-commerce storefront built for BCA Semester V Full-Stack
            Development II using React JS, React Router, PHP, MySQLi, and MySQL.
          </p>
        </div>

        <div>
          <h4>Buyer Journey</h4>
          <ul>
            <li><Link to="/products">Browse &amp; Filter</Link></li>
            <li><Link to="/cart">Shopping Cart</Link></li>
            <li><Link to="/checkout">COD Checkout</Link></li>
            <li><Link to="/orders">Track My Orders</Link></li>
          </ul>
        </div>

        <div>
          <h4>Seller Central</h4>
          <ul>
            <li><Link to="/login">Seller &amp; Buyer Login</Link></li>
            <li><Link to="/seller">Seller Dashboard</Link></li>
            <li><Link to="/seller/products">Manage Inventory</Link></li>
            <li><Link to="/seller/orders">Order Fulfilment</Link></li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        CartNest • Cash on Delivery Demo • Local Windows XAMPP + Vite Setup
      </div>
    </footer>
  );
};

export default Footer;
