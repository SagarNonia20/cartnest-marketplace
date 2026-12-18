import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchSellerOverview } from '../../api/api';
import { formatDate, formatINR } from '../../utils/format';

// Seller Dashboard: Displays active listings, low-stock count, pending orders & delivered sales from MySQL
const SellerDashboardPage = () => {
  const [stats, setStats] = useState({
    activeListings: 0,
    lowStockCount: 0,
    pendingOrdersCount: 0,
    deliveredSales: 0
  });
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    fetchSellerOverview()
      .then((data) => {
        if (!active) return;
        setStats(data.stats);
        setProducts(data.products);
        setOrders(data.orders);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load seller dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="state-box">Loading seller metrics from MySQL...</div>;
  }

  if (error) {
    return <div className="state-box error">{error}</div>;
  }

  const lowStockProducts = products.filter((p) => p.stock <= 5);
  const recentOrders = orders.slice(0, 5);

  return (
    <div className="form-stack" style={{ gap: '20px' }}>
      <div className="catalog-top" style={{ marginBottom: 0 }}>
        <div>
          <h1>Seller Dashboard</h1>
          <p className="muted-text">
            Live store performance calculated directly from MySQL tables.
          </p>
        </div>
        <Link to="/seller/products" className="btn btn-accent">
          + Add / Edit Products
        </Link>
      </div>

      {/* 4 KPI Cards Calculated from MySQL */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Active Listings</div>
          <div className="kpi-value">{stats.activeListings}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Low-Stock Items (≤ 5)</div>
          <div className="kpi-value" style={{ color: stats.lowStockCount > 0 ? '#b45309' : undefined }}>
            {stats.lowStockCount}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Pending Orders</div>
          <div className="kpi-value">{stats.pendingOrdersCount}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Delivered Sales (₹)</div>
          <div className="kpi-value" style={{ color: '#15803d' }}>
            {formatINR(stats.deliveredSales)}
          </div>
        </div>
      </div>

      {/* Low Stock Watchlist */}
      <div className="card-panel">
        <div className="section-heading">
          <h2>Low-Stock Alert Items</h2>
          <Link to="/seller/products" className="section-link">
            Manage Inventory →
          </Link>
        </div>

        {lowStockProducts.length === 0 ? (
          <p className="muted-text">All your active listings have healthy stock (&gt; 5 units).</p>
        ) : (
          <div>
            {lowStockProducts.map((product) => (
              <div key={product.id} className="seller-product-row">
                <div className="seller-product-left">
                  <img src={product.image} alt={product.name} />
                  <div>
                    <strong>{product.name}</strong>
                    <p className="muted-text">{product.category} • {formatINR(product.price)}</p>
                  </div>
                </div>
                <span className={product.stock === 0 ? 'stock-out' : 'stock-low'}>
                  {product.stock === 0 ? 'Out of Stock (0)' : `Only ${product.stock} left`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Seller Orders Preview */}
      <div className="card-panel">
        <div className="section-heading">
          <h2>Recent Orders for Your Shop</h2>
          <Link to="/seller/orders" className="section-link">
            Update Order Statuses →
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <p className="muted-text">No buyer orders for your products yet.</p>
        ) : (
          <div>
            {recentOrders.map((order) => (
              <div key={order.orderId} className="seller-product-row">
                <div>
                  <strong>Order #{order.orderNumber}</strong>
                  <p className="muted-text">
                    Buyer: {order.deliveryName} • {formatDate(order.createdAt)} •{' '}
                    {order.items.length} item{order.items.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <strong>{formatINR(order.sellerSubtotal)}</strong>
                  <span className={`status-pill ${order.status.toLowerCase()}`}>
                    {order.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SellerDashboardPage;
