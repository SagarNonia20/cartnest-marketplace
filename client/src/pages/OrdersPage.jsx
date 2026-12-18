import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchBuyerOrders } from '../api/api';
import { formatDate, formatINR } from '../utils/format';

// Displays buyer's past and active orders with independent status per seller item
const OrdersPage = () => {
  const [searchParams] = useSearchParams();
  const placedOrderNumber = searchParams.get('placed');

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    fetchBuyerOrders()
      .then((list) => {
        if (active) setOrders(list);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load your orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="container page-section">
      <div className="catalog-top">
        <div>
          <h1>My Orders</h1>
          <p className="muted-text">
            Track items purchased, prices paid, and delivery progress for each seller.
          </p>
        </div>
        <Link to="/products" className="btn btn-outline">
          Continue Shopping
        </Link>
      </div>

      {placedOrderNumber && (
        <div className="status-banner success" style={{ marginBottom: '18px' }}>
          <span>
            Order <strong>#{placedOrderNumber}</strong> placed successfully! Your Cash on
            Delivery order has been sent to the respective seller(s).
          </span>
        </div>
      )}

      {loading && <div className="state-box">Loading your orders...</div>}
      {error && <div className="state-box error">{error}</div>}

      {!loading && !error && orders.length === 0 && (
        <div className="state-box">
          <h3>No orders placed yet</h3>
          <p className="muted-text">Browse products and place your first order.</p>
          <Link to="/products" className="btn btn-accent">
            Shop Now
          </Link>
        </div>
      )}

      {!loading && !error && orders.length > 0 && (
        <div className="orders-stack">
          {orders.map((order) => (
            <article key={order.id} className="order-card">
              <div className="order-header">
                <div>
                  <strong>Order #{order.orderNumber}</strong>
                  <span className="muted-text"> • Placed on {formatDate(order.createdAt)}</span>
                </div>
                <div>
                  <span className="muted-text">Total Paid ({order.paymentMethod}): </span>
                  <strong>{formatINR(order.totalAmount)}</strong>
                </div>
              </div>

              <div className="order-delivery-meta">
                <span>
                  Deliver to: <strong>{order.deliveryName}</strong> ({order.phone}) —{' '}
                  {order.address}, PIN {order.pinCode}
                </span>
                <span>
                  Subtotal: {formatINR(order.subtotal)} • Delivery:{' '}
                  {order.shippingFee === 0 ? 'FREE' : formatINR(order.shippingFee)}
                </span>
              </div>

              <div className="order-items-list">
                {order.items.map((item) => (
                  <div key={item.id} className="order-line-card">
                    <div className="order-line-left">
                      <img src={item.productImage} alt={item.productName} />
                      <div>
                        {item.productId && item.productIsActive ? (
                          <Link to={`/products/${item.productId}`} className="product-title">
                            {item.productName}
                          </Link>
                        ) : (
                          <span className="product-title">
                            {item.productName}{' '}
                            <span className="muted-text" style={{ fontSize: '0.8rem' }}>
                              (Listing archived)
                            </span>
                          </span>
                        )}
                        <p className="product-seller">Seller: {item.sellerName}</p>
                        <p className="muted-text">
                          Qty: {item.quantity} × {formatINR(item.unitPrice)} paid ={' '}
                          <strong>{formatINR(item.lineTotal)}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="order-line-right">
                      <span className={`status-pill ${item.status.toLowerCase()}`}>
                        {item.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default OrdersPage;
